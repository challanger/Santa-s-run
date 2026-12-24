import { RoadNetwork } from './roadNetwork';
import type { BuildingKind, BuildingSpec, Landmark, Point, Rect, Town } from './types';

/** The parts of Tiled's JSON format (.tmj or .json) that the game reads. */
export interface TiledObject {
  id: number;
  name: string;
  type?: string;
  /** Tiled 1.9 wrote the class here instead of in `type`. */
  class?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  gid?: number;
}

export interface TiledLayer {
  name: string;
  type: string;
  data?: number[] | string;
  objects?: TiledObject[];
}

export interface TiledTileset {
  firstgid: number;
  name?: string;
  source?: string;
  tiles?: { id: number; type?: string; class?: string }[];
}

export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  infinite?: boolean;
  layers: TiledLayer[];
  tilesets: TiledTileset[];
}

export interface WorldMap {
  width: number;
  height: number;
  tileSize: number;
  roads: RoadNetwork;
  buildings: BuildingSpec[];
  towns: Town[];
  landmarks: Landmark[];
  santaStart: Point;
  policeStarts: Point[];
  /** Where the snowmen stand, from the "props" layer. */
  snowmen: Point[];
  /** The middle of each decorated tree in the "landmarks" layer. Birds live in them. */
  christmasTrees: Point[];
}

const BUILDING_KINDS: readonly string[] = ['house', 'school', 'church', 'business'];
/** Tiled keeps flip and rotation flags in the top four bits of a tile id. */
const GID_MASK = 0x0fffffff;

/** Turns a Tiled map into the game world. Throws a readable error when the map is missing something. */
export function parseMap(map: TiledMap): WorldMap {
  if (map.infinite) throw new Error('Map: turn off "Infinite" in Tiled (Map > Map Properties)');
  if (map.tilewidth !== map.tileheight) throw new Error('Map: tiles must be square');
  const external = map.tilesets.find((set) => set.source);
  if (external) throw new Error(`Map: embed the tileset "${external.source}" in Tiled (Tilesets panel > Embed Tileset)`);

  const tileSize = map.tilewidth;
  const roadData = layer(map, 'roads', 'tilelayer').data;
  if (!Array.isArray(roadData)) throw new Error('Map: set the Tile Layer Format to CSV in Tiled');

  const towns: Town[] = objects(map, 'towns').map(({ name, x, y, width, height }) => ({ name, x, y, width, height }));
  const buildings = objects(map, 'buildings').map((object) => building(map, object, towns));
  if (!buildings.length) throw new Error('Map: the "buildings" layer is empty');

  const markers = objects(map, 'markers');
  const start = markers.find((marker) => classOf(marker) === 'santa');
  if (!start) throw new Error('Map: add a point of class "santa" to the "markers" layer');
  const policeStarts = markers.filter((marker) => classOf(marker) === 'police').map(({ x, y }) => ({ x, y }));
  if (!policeStarts.length) throw new Error('Map: add at least one point of class "police" to the "markers" layer');

  const landmarks = objects(map, 'landmarks').map((object) => ({ name: object.name, objectClass: classOf(object), ...tileObject(map, object) }));
  return {
    width: map.width * tileSize,
    height: map.height * tileSize,
    tileSize,
    roads: new RoadNetwork(map.width, map.height, tileSize, roadData.map((gid) => gid !== 0)),
    buildings,
    towns,
    landmarks,
    santaStart: { x: start.x, y: start.y },
    policeStarts,
    christmasTrees: landmarks
      .filter((l) => (l.objectClass || l.tileClass) === 'christmas_tree')
      .map((l) => ({ x: l.x + l.width / 2, y: l.y + l.height / 2 })),
    snowmen: propsOfClass(map, 'snowman'),
  };
}

function layer(map: TiledMap, name: string, type: string): TiledLayer {
  const found = map.layers.find((candidate) => candidate.name === name && candidate.type === type);
  if (!found) throw new Error(`Map: the ${type} "${name}" is missing`);
  return found;
}

function objects(map: TiledMap, name: string): TiledObject[] {
  return layer(map, name, 'objectgroup').objects ?? [];
}

/** The middle of every tile of one class in the "props" layer, which is optional. */
function propsOfClass(map: TiledMap, wanted: string): Point[] {
  const data = map.layers.find((candidate) => candidate.name === 'props')?.data;
  if (!Array.isArray(data)) return [];
  const gids = new Set(map.tilesets.flatMap((set) => (set.tiles ?? []).filter((tile) => classOf(tile) === wanted).map((tile) => set.firstgid + tile.id)));
  return data.flatMap((gid, i) =>
    gids.has(gid & GID_MASK) ? [{ x: ((i % map.width) + 0.5) * map.tilewidth, y: (Math.floor(i / map.width) + 0.5) * map.tileheight }] : [],
  );
}

function classOf(item: { type?: string; class?: string } | undefined): string {
  return item?.type || item?.class || '';
}

function tileObject(map: TiledMap, object: TiledObject): Rect & { tileset: string; frame: number; tileClass: string } {
  if (!object.gid) throw new Error(`Map: object ${object.id} must be placed with Insert Tile`);
  const gid = object.gid & GID_MASK;
  const set = [...map.tilesets].sort((a, b) => b.firstgid - a.firstgid).find((candidate) => candidate.firstgid <= gid);
  if (!set) throw new Error(`Map: object ${object.id} uses an unknown tile`);
  const frame = gid - set.firstgid;
  return {
    x: object.x,
    y: object.y - object.height, // Tiled anchors tile objects at the bottom left
    width: object.width,
    height: object.height,
    tileset: set.name ?? '',
    frame,
    tileClass: classOf(set.tiles?.find((tile) => tile.id === frame)),
  };
}

function building(map: TiledMap, object: TiledObject, towns: readonly Town[]): BuildingSpec {
  const { tileClass, ...placed } = tileObject(map, object);
  const kind = classOf(object) || tileClass;
  if (!BUILDING_KINDS.includes(kind)) {
    throw new Error(`Map: building ${object.id} has class "${kind}", expected one of ${BUILDING_KINDS.join(', ')}`);
  }
  const x = placed.x + placed.width / 2;
  const y = placed.y + placed.height / 2;
  const town = towns.find((t) => x >= t.x && x < t.x + t.width && y >= t.y && y < t.y + t.height);
  if (!town) throw new Error(`Map: building ${object.id} is outside every town in the "towns" layer`);
  return { id: object.id, kind: kind as BuildingKind, town: town.name, ...placed };
}
