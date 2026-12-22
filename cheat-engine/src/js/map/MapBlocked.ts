// 不可通行地块缓存。
//
// 地图图块是否可通行由引擎根据图块 / 区域设置计算，逐格调用 4 个方向在
// 大地图上开销明显。这里以 $dataMap 实例为键缓存结果：换地图时新对象自然
// 得到新缓存，旧地图随 WeakMap 回收，不需要手动失效。
const DIRECTIONS = [2, 4, 6, 8];

const cache = new WeakMap<object, Set<string>>();

export function readBlockedCells(game: any): Set<string> {
  const dataMap = game && game.$dataMap;

  if (!dataMap || !dataMap.data) {
    return new Set();
  }

  const cached = cache.get(dataMap);

  if (cached) {
    return cached;
  }

  const width = Number(dataMap.width) || 0;
  const height = Number(dataMap.height) || 0;
  const map = game.$gameMap;
  const blocked = new Set<string>();

  if (
    width <= 0 ||
    height <= 0 ||
    !map ||
    typeof map.isPassable !== "function"
  ) {
    cache.set(dataMap, blocked);
    return blocked;
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let passable = false;

      for (const direction of DIRECTIONS) {
        try {
          if (map.isPassable(x, y, direction)) {
            passable = true;
            break;
          }
        } catch (error: any) {
          passable = true;
          break;
        }
      }

      if (!passable) {
        blocked.add(`${x},${y}`);
      }
    }
  }

  cache.set(dataMap, blocked);

  return blocked;
}

// 当前地图上会阻挡通行的运行时事件格（忽略已擦除和穿透事件）。
// 与图块不可通行集合合并后，寻路会绕开站在路上的事件 / NPC。
export function readEventBlockedCells(game: any): Set<string> {
  const map = game && game.$gameMap;
  const events = map && typeof map.events === "function" ? map.events() : null;
  const blocked = new Set<string>();

  if (!Array.isArray(events)) {
    return blocked;
  }

  for (const event of events) {
    if (!event || event._erased || event._through) {
      continue;
    }

    const x = Math.floor(Number(event._x ?? event.x));
    const y = Math.floor(Number(event._y ?? event.y));

    if (Number.isFinite(x) && Number.isFinite(y)) {
      blocked.add(`${x},${y}`);
    }
  }

  return blocked;
}
