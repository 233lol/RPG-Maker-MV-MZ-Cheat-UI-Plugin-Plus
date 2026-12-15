// 敌群 / 主动战斗工具：读取数据库敌群、发起原版战斗、运行地图战斗事件、
// 以及在战斗中召唤增援。
//
// 所有函数都接受 game 对象而不是直接读全局，方便单测；面板传入游戏窗口。
// 发起战斗前会检查当前场景 / 事件 / 消息 / 传送状态，避免把游戏卡在半路。
import { runEventCommands } from "../event-analyzer/EventRunner.js";
import {
  prepareBattleAssets,
  prepareTroopBattleAssets,
} from "./BattleAssets.js";

const BATTLE_COMMAND = 301;
const CUSTOM_TROOP_ID = -1;

export interface TroopMemberRow {
  enemyId: number;
  name: string;
  hidden: boolean;
  x: number;
  y: number;
}

export interface TroopRow {
  id: number;
  name: string;
  members: TroopMemberRow[];
}

export interface EnemyOption {
  id: number;
  name: string;
}

export interface MapBattleEventRow {
  eventId: number;
  name: string;
  troopId: number;
  pageIndex: number;
}

export type BattleBlockReason =
  | ""
  | "no-game"
  | "not-map"
  | "in-battle"
  | "event-running"
  | "message"
  | "transferring";

export type BattleActionResult =
  { ok: true; reason: "ok" } | { ok: false; reason: string };

function listOf(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function finite(value: unknown, fallback = 0): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

export function readEnemyOptions(dataEnemies: unknown): EnemyOption[] {
  return listOf(dataEnemies)
    .map((enemy: any, index: number) => {
      if (!enemy || Number(enemy.id) <= 0) {
        return null;
      }

      return {
        id: Number(enemy.id),
        name: String(enemy.name || `#${index}`),
      };
    })
    .filter((row): row is EnemyOption => !!row);
}

export function readTroops(
  dataTroops: unknown,
  dataEnemies: unknown = [],
): TroopRow[] {
  const enemies = listOf(dataEnemies);

  return listOf(dataTroops)
    .map((troop: any) => {
      if (!troop || Number(troop.id) <= 0) {
        return null;
      }

      const members = listOf(troop.members).map((member: any) => {
        const enemyId = Number(member && member.enemyId) || 0;
        const enemy = enemyId > 0 ? enemies[enemyId] : null;

        return {
          enemyId,
          name: String((enemy && enemy.name) || `#${enemyId}`),
          hidden: !!(member && member.hidden),
          x: finite(member && member.x),
          y: finite(member && member.y),
        };
      });

      return {
        id: Number(troop.id),
        name: String(troop.name || `#${troop.id}`),
        members,
      };
    })
    .filter((row): row is TroopRow => !!row);
}

export function isInBattle(game: any): boolean {
  if (!game || !game.SceneManager || !game.Scene_Battle) {
    return false;
  }

  try {
    return game.SceneManager._scene instanceof game.Scene_Battle;
  } catch (error: any) {
    return false;
  }
}

export function battleBlockReason(game: any): BattleBlockReason {
  if (
    !game ||
    !game.SceneManager ||
    !game.$gameMap ||
    !game.$gamePlayer ||
    !game.Scene_Battle
  ) {
    return "no-game";
  }

  if (isInBattle(game)) {
    return "in-battle";
  }

  try {
    const scene = game.SceneManager._scene;

    if (game.Scene_Map && !(scene instanceof game.Scene_Map)) {
      return "not-map";
    }
  } catch (error: any) {
    return "not-map";
  }

  try {
    if (
      game.$gameMap &&
      typeof game.$gameMap.isEventRunning === "function" &&
      game.$gameMap.isEventRunning()
    ) {
      return "event-running";
    }
  } catch (error: any) {
    // 引擎版本差异时忽略该检查
  }

  try {
    if (
      game.$gameMessage &&
      typeof game.$gameMessage.isBusy === "function" &&
      game.$gameMessage.isBusy()
    ) {
      return "message";
    }
  } catch (error: any) {
    // 忽略
  }

  try {
    if (
      game.$gamePlayer &&
      typeof game.$gamePlayer.isTransferring === "function" &&
      game.$gamePlayer.isTransferring()
    ) {
      return "transferring";
    }
  } catch (error: any) {
    // 忽略
  }

  return "";
}

function firstBattleTroopId(list: unknown): number {
  for (const command of listOf(list)) {
    if (!command || Number(command.code) !== BATTLE_COMMAND) {
      continue;
    }

    const parameters = listOf(command.parameters);
    // MV / MZ 常见写法是 [troopId, canEscape, canLose]；部分插件会把
    // 0 或 "当前敌群" 放在第一位，因此同时检查第二个参数。
    const first = Number(parameters[0]);
    const second = Number(parameters[1]);

    if (Number.isInteger(first) && first > 0) {
      return first;
    }

    if (Number.isInteger(second) && second > 0) {
      return second;
    }
  }

  return 0;
}

/**
 * 列出当前地图上与战斗指令关联的事件。优先使用正在运行的事件页面；
 * 没有实时事件时退回数据库页面的全部页。
 */
export function findMapBattleEvents(game: any): MapBattleEventRow[] {
  const data = game && game.$dataMap;
  const map = game && game.$gameMap;

  if (!data || !data.events) {
    return [];
  }

  const rows: MapBattleEventRow[] = [];
  const seen = new Set<string>();
  const push = (
    eventId: number,
    name: string,
    troopId: number,
    pageIndex: number,
  ) => {
    if (eventId <= 0 || troopId <= 0) {
      return;
    }

    const key = `${eventId}:${troopId}:${pageIndex}`;

    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    rows.push({ eventId, name, troopId, pageIndex });
  };

  let liveEvents: any[] | null = null;

  try {
    if (map && typeof map.events === "function") {
      liveEvents = listOf(map.events());
    }
  } catch (error: any) {
    liveEvents = null;
  }

  if (liveEvents && liveEvents.length > 0) {
    for (const event of liveEvents) {
      if (!event || event._erased) {
        continue;
      }

      const eventId = Number(
        event._eventId ||
          (typeof event.eventId === "function" && event.eventId()),
      );
      const row = data.events[eventId];
      let page: any = null;

      try {
        page =
          typeof event.page === "function"
            ? event.page()
            : row && row.pages && row.pages[event._pageIndex || 0];
      } catch (error: any) {
        page = null;
      }

      const pageIndex = Number(event._pageIndex) || 0;
      const troopId = firstBattleTroopId(page && page.list);

      push(
        eventId,
        String((row && row.name) || `#${eventId}`),
        troopId,
        pageIndex,
      );
    }

    return rows;
  }

  for (const [key, event] of Object.entries(data.events)) {
    if (!event) {
      continue;
    }

    const eventId = Number((event as any).id || key);

    for (const [pageIndex, page] of listOf((event as any).pages).entries()) {
      const troopId = firstBattleTroopId((page as any) && (page as any).list);
      push(
        eventId,
        String((event as any).name || `#${eventId}`),
        troopId,
        pageIndex,
      );
    }
  }

  return rows;
}

export function findTroopMapEvents(
  game: any,
  troopId: number,
): MapBattleEventRow[] {
  const id = Number(troopId);

  return findMapBattleEvents(game).filter((row) => row.troopId === id);
}

function startBattle(
  game: any,
  troopId: number,
  options: { canEscape?: boolean; canLose?: boolean } = {},
): BattleActionResult {
  const reason = battleBlockReason(game);

  if (reason) {
    return { ok: false, reason };
  }

  try {
    if (!game.BattleManager || typeof game.BattleManager.setup !== "function") {
      return { ok: false, reason: "no-battle-manager" };
    }

    // 敌群 / 角色缺失图片文件时先注入占位位图，避免进入战斗时加载报错。
    prepareTroopBattleAssets(game, Number(troopId));

    game.BattleManager.setup(
      Number(troopId),
      options.canEscape !== false,
      options.canLose === true,
    );

    if (
      game.$gamePlayer &&
      typeof game.$gamePlayer.makeEncounterCount === "function"
    ) {
      game.$gamePlayer.makeEncounterCount();
    }

    game.SceneManager.push(game.Scene_Battle);
    return { ok: true, reason: "ok" };
  } catch (error: any) {
    console.warn("[cheat plugin] 发起战斗失败", error);
    return { ok: false, reason: "failed" };
  }
}

export function startTroopBattle(
  game: any,
  troopId: number,
  options: { canEscape?: boolean; canLose?: boolean } = {},
): BattleActionResult {
  const id = Number(troopId);

  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, reason: "invalid-troop" };
  }

  return startBattle(game, id, options);
}

export function startCustomBattle(
  game: any,
  enemyIds: unknown,
): BattleActionResult {
  const ids = listOf(enemyIds)
    .map((value) => Number(value))
    .filter((id) => Number.isInteger(id) && id > 0);

  if (ids.length === 0) {
    return { ok: false, reason: "empty-roster" };
  }

  const troops = game && game.$dataTroops;

  if (!troops) {
    return { ok: false, reason: "no-game" };
  }

  const columns = Math.min(3, ids.length);
  const members = ids.map((enemyId, index) => ({
    enemyId,
    x: 400 + ((index % columns) - (columns - 1) / 2) * 140,
    y: 300 + Math.floor(index / columns) * 110,
    hidden: false,
  }));

  troops[CUSTOM_TROOP_ID] = {
    id: CUSTOM_TROOP_ID,
    name: "Custom Battle",
    members,
  };

  const result = startBattle(game, CUSTOM_TROOP_ID);

  if (!result.ok) {
    delete troops[CUSTOM_TROOP_ID];
  }

  return result;
}

export function canReinforce(game: any): boolean {
  if (!isInBattle(game)) {
    return false;
  }

  try {
    const phase = String(game.BattleManager && game.BattleManager._phase);

    return phase === "input" || phase === "turn" || phase === "turnEnd";
  } catch (error: any) {
    return false;
  }
}

export function reinforceEnemy(game: any, enemyId: number): BattleActionResult {
  const id = Number(enemyId);

  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, reason: "invalid-enemy" };
  }

  if (!isInBattle(game)) {
    return { ok: false, reason: "not-in-battle" };
  }

  if (!canReinforce(game)) {
    return { ok: false, reason: "unsafe-phase" };
  }

  try {
    const troop = game.$gameTroop;
    const EnemyClass = game.Game_Enemy;

    if (
      !troop ||
      !Array.isArray(troop._enemies) ||
      typeof EnemyClass !== "function"
    ) {
      return { ok: false, reason: "no-troop" };
    }

    prepareBattleAssets(game, [id]);

    const count =
      typeof troop.members === "function" ? troop.members().length : 0;
    const x = 400 + ((count % 3) - 1) * 140;
    const y = 300 + Math.floor(count / 3) * 110;
    const enemy = new EnemyClass(id, x, y);

    troop._enemies.push(enemy);

    if (typeof troop.makeUniqueNames === "function") {
      troop.makeUniqueNames();
    }

    // 尽力补一个战斗精灵；插件自定义 Spriteset 时失败不影响战斗逻辑。
    try {
      const spriteset = game.BattleManager && game.BattleManager._spriteset;
      const SpriteClass = game.Sprite_Enemy;

      if (
        spriteset &&
        Array.isArray(spriteset._enemySprites) &&
        typeof SpriteClass === "function"
      ) {
        const sprite = new SpriteClass(enemy);
        spriteset._enemySprites.push(sprite);

        if (typeof spriteset.addChild === "function") {
          spriteset.addChild(sprite);
        }
      }

      if (
        game.SceneManager &&
        game.SceneManager._scene &&
        typeof game.SceneManager._scene.refreshStatus === "function"
      ) {
        game.SceneManager._scene.refreshStatus();
      }
    } catch (error: any) {
      // 视觉刷新失败时仍保留已经加入的敌群成员
    }

    return { ok: true, reason: "ok" };
  } catch (error: any) {
    console.warn("[cheat plugin] 召唤增援失败", error);
    return { ok: false, reason: "failed" };
  }
}

/**
 * 运行当前地图上包含指定战斗指令的事件。找不到对应事件时返回 no-event。
 */
export function runMapBattleEvent(
  game: any,
  eventId: number,
  troopId: number,
): BattleActionResult {
  const id = Number(eventId);
  const troop = Number(troopId);

  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, reason: "invalid-event" };
  }

  const dataEvent =
    game && game.$dataMap && game.$dataMap.events
      ? game.$dataMap.events[id]
      : null;

  if (!dataEvent) {
    return { ok: false, reason: "no-event" };
  }

  let list: any[] | null = null;

  try {
    const liveEvent =
      game.$gameMap && typeof game.$gameMap.events === "function"
        ? game.$gameMap.events().find((event: any) => {
            return (
              Number(
                event._eventId ||
                  (typeof event.eventId === "function" && event.eventId()),
              ) === id
            );
          })
        : null;

    if (liveEvent && typeof liveEvent.page === "function") {
      list = liveEvent.page() && liveEvent.page().list;
    }
  } catch (error: any) {
    list = null;
  }

  if (!list) {
    const pages = listOf(dataEvent.pages);
    const match = pages.find((page: any) => {
      return firstBattleTroopId(page && page.list) === troop;
    });

    list = match ? match.list : null;
  }

  if (!list || firstBattleTroopId(list) !== troop) {
    return { ok: false, reason: "no-event" };
  }

  prepareTroopBattleAssets(game, troop);

  const result = runEventCommands(game, "map", list, {
    eventId: id,
    mapId:
      game.$gameMap && typeof game.$gameMap.mapId === "function"
        ? game.$gameMap.mapId()
        : 0,
  });

  return result.ok
    ? { ok: true, reason: "ok" }
    : { ok: false, reason: result.reason };
}
