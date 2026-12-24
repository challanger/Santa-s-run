export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

/** A tile position on the road grid. */
export interface Cell {
  col: number;
  row: number;
}

export type BuildingKind = 'house' | 'school' | 'church' | 'business';

/** A building as placed in the Tiled map. x and y are its top left corner. */
export interface BuildingSpec extends Rect {
  id: number;
  kind: BuildingKind;
  town: string;
  tileset: string;
  frame: number;
}

/** A building during play. */
export interface Building extends BuildingSpec {
  decorated: boolean;
  delivered: boolean;
  lightsOn: boolean;
  /** Time until the lights go out, or null while nothing is counting down. */
  lightsOffIn: number | null;
  /** Buildings directly to the left and right. */
  neighbours: number[];
}

export interface Town extends Rect {
  name: string;
}

export interface Landmark extends Rect {
  name: string;
  tileset: string;
  frame: number;
}
