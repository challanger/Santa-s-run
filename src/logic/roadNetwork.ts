import type { Cell, Point } from './types';

const STEPS: readonly Cell[] = [
  { col: 0, row: -1 },
  { col: 1, row: 0 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
];

/** The road tiles of the map, with the routing the police cars need. */
export class RoadNetwork {
  constructor(
    readonly cols: number,
    readonly rows: number,
    readonly tileSize: number,
    private readonly road: readonly boolean[],
  ) {
    if (road.length !== cols * rows) throw new Error(`Road grid has ${road.length} cells, expected ${cols * rows}`);
  }

  isRoad(cell: Cell): boolean {
    const { col, row } = cell;
    return col >= 0 && row >= 0 && col < this.cols && row < this.rows && this.road[row * this.cols + col];
  }

  cellAt(point: Point): Cell {
    return { col: Math.floor(point.x / this.tileSize), row: Math.floor(point.y / this.tileSize) };
  }

  centreOf(cell: Cell): Point {
    return { x: (cell.col + 0.5) * this.tileSize, y: (cell.row + 0.5) * this.tileSize };
  }

  /** The road tile closest to a point, or null when the map has no roads. */
  nearestRoad(point: Point): Cell | null {
    let best: Cell | null = null;
    let bestDistance = Infinity;
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        if (!this.road[row * this.cols + col]) continue;
        const centre = this.centreOf({ col, row });
        const distance = (centre.x - point.x) ** 2 + (centre.y - point.y) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { col, row };
        }
      }
    }
    return best;
  }

  roadsWithin(centre: Cell, radius: number): Cell[] {
    const found: Cell[] = [];
    for (let row = centre.row - radius; row <= centre.row + radius; row++) {
      for (let col = centre.col - radius; col <= centre.col + radius; col++) {
        if (this.isRoad({ col, row }) && Math.hypot(col - centre.col, row - centre.row) <= radius) found.push({ col, row });
      }
    }
    return found;
  }

  neighboursOf(cell: Cell): Cell[] {
    return STEPS.map((step) => ({ col: cell.col + step.col, row: cell.row + step.row })).filter((next) => this.isRoad(next));
  }

  /** Shortest route along the roads, both ends included, or null when they are not connected. */
  findPath(from: Cell, to: Cell): Cell[] | null {
    if (!this.isRoad(from) || !this.isRoad(to)) return null;
    const start = from.row * this.cols + from.col;
    const goal = to.row * this.cols + to.col;
    const cameFrom = new Int32Array(this.road.length).fill(-1);
    cameFrom[start] = start;
    const queue = [start];
    for (let head = 0; head < queue.length && cameFrom[goal] === -1; head++) {
      const current = queue[head];
      const row = Math.floor(current / this.cols);
      const col = current % this.cols;
      for (const step of STEPS) {
        const next = { col: col + step.col, row: row + step.row };
        const index = next.row * this.cols + next.col;
        if (this.isRoad(next) && cameFrom[index] === -1) {
          cameFrom[index] = current;
          queue.push(index);
        }
      }
    }
    if (cameFrom[goal] === -1) return null;
    const path: Cell[] = [];
    for (let at = goal; ; at = cameFrom[at]) {
      path.push({ col: at % this.cols, row: Math.floor(at / this.cols) });
      if (at === start) return path.reverse();
    }
  }
}
