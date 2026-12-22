// 地图寻路：基于不可通行格做四方向最短路（BFS），结果用于地图上的路线预览和
// 沿路线移动。RPG Maker 的角色只能上下左右移动，所以不做八方向 / 对角线。
export interface PathTile {
  x: number;
  y: number;
}

const MAX_VISITED = 200000;

const STEPS: ReadonlyArray<{ dx: number; dy: number; direction: number }> = [
  { dx: 1, dy: 0, direction: 6 },
  { dx: 0, dy: 1, direction: 2 },
  { dx: -1, dy: 0, direction: 4 },
  { dx: 0, dy: -1, direction: 8 },
];

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function validTile(tile: any, width: number, height: number): boolean {
  if (
    !tile ||
    !Number.isInteger(Number(tile.x)) ||
    !Number.isInteger(Number(tile.y))
  ) {
    return false;
  }

  const x = Number(tile.x);
  const y = Number(tile.y);

  return x >= 0 && y >= 0 && x < width && y < height;
}

/**
 * 找从 start 到 goal 的最短路径（含起点和终点）。
 * 除终点外不会经过 blocked 中的格子；终点允许落在事件 / 不可通行格上，
 * 因为事件可能放在墙边或不可通行图块上，玩家只需要走到目标位置。
 */
export function findPath(
  start: PathTile | null | undefined,
  goal: PathTile | null | undefined,
  width: number,
  height: number,
  blocked?: Set<string> | null,
): PathTile[] | null {
  const mapWidth = Math.max(0, Math.floor(Number(width) || 0));
  const mapHeight = Math.max(0, Math.floor(Number(height) || 0));

  if (
    mapWidth <= 0 ||
    mapHeight <= 0 ||
    !validTile(start, mapWidth, mapHeight) ||
    !validTile(goal, mapWidth, mapHeight)
  ) {
    return null;
  }

  const startPoint = { x: Number(start!.x), y: Number(start!.y) };
  const goalPoint = { x: Number(goal!.x), y: Number(goal!.y) };

  if (startPoint.x === goalPoint.x && startPoint.y === goalPoint.y) {
    return [startPoint];
  }

  const blockedCells = blocked instanceof Set ? blocked : new Set<string>();
  const goalKey = cellKey(goalPoint.x, goalPoint.y);
  const startKey = cellKey(startPoint.x, startPoint.y);
  const queue: PathTile[] = [startPoint];
  const parents = new Map<string, string | null>();
  const coordinates = new Map<string, PathTile>();

  parents.set(startKey, null);
  coordinates.set(startKey, startPoint);

  let head = 0;
  let visited = 0;

  while (head < queue.length) {
    const current = queue[head];
    head += 1;

    if (!current) {
      break;
    }

    visited += 1;

    if (visited > MAX_VISITED) {
      return null;
    }

    for (const step of STEPS) {
      const nx = current.x + step.dx;
      const ny = current.y + step.dy;

      if (nx < 0 || ny < 0 || nx >= mapWidth || ny >= mapHeight) {
        continue;
      }

      const key = cellKey(nx, ny);

      if (parents.has(key)) {
        continue;
      }

      if (key !== goalKey && blockedCells.has(key)) {
        continue;
      }

      const next = { x: nx, y: ny };

      parents.set(key, cellKey(current.x, current.y));
      coordinates.set(key, next);

      if (key === goalKey) {
        return rebuildPath(parents, coordinates, goalKey);
      }

      queue.push(next);
    }
  }

  return null;
}

function rebuildPath(
  parents: Map<string, string | null>,
  coordinates: Map<string, PathTile>,
  goalKey: string,
): PathTile[] {
  const reversed: PathTile[] = [];
  let key: string | null | undefined = goalKey;

  while (key) {
    const tile = coordinates.get(key);

    if (tile) {
      reversed.push(tile);
    }

    key = parents.get(key);
  }

  return reversed.reverse();
}

/**
 * 把路径转换成 RPG Maker 的方向序列（2 下 / 4 左 / 6 右 / 8 上）。
 */
export function pathToDirections(
  path: readonly PathTile[] | null | undefined,
): number[] {
  const list = Array.isArray(path) ? path : [];
  const directions: number[] = [];

  for (let index = 1; index < list.length; index++) {
    const previous = list[index - 1];
    const current = list[index];
    const dx = Number(current.x) - Number(previous.x);
    const dy = Number(current.y) - Number(previous.y);

    if (dx === 1 && dy === 0) {
      directions.push(6);
    } else if (dx === -1 && dy === 0) {
      directions.push(4);
    } else if (dx === 0 && dy === 1) {
      directions.push(2);
    } else if (dx === 0 && dy === -1) {
      directions.push(8);
    }
  }

  return directions;
}

// 移动路线指令码和方向码不同：1 下 / 2 左 / 3 右 / 4 上，最后以 0 结束。
const MOVE_ROUTE_CODES: Record<number, number> = {
  2: 1,
  4: 2,
  6: 3,
  8: 4,
};

export interface MoveRouteCommand {
  code: number;
  indent: number;
  parameters: any[];
}

export function buildMoveRoute(path: readonly PathTile[] | null | undefined): {
  list: MoveRouteCommand[];
  repeat: boolean;
  skippable: boolean;
  wait: boolean;
} {
  const list: MoveRouteCommand[] = pathToDirections(path)
    .map((direction) => MOVE_ROUTE_CODES[direction])
    .filter((code): code is number => Number.isInteger(code))
    .map((code) => ({
      code,
      indent: 0,
      parameters: [] as any[],
    }));

  list.push({ code: 0, indent: 0, parameters: [] });

  return {
    list,
    repeat: false,
    skippable: true,
    wait: false,
  };
}
