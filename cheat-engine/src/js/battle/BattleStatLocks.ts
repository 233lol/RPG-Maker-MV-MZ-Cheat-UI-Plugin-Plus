// 战斗中 HP / MP / TP 的持续写回。
//
// 每行（我方角色 / 敌方成员）可以锁定当前三项数值，锁定期间由这里的
// 定时器写回，避免被攻击或技能改掉。敌方锁按「敌群索引」记录，战斗结束
// （离开 Scene_Battle）时自动清掉；我方锁按 actorId 记录，跨战斗保留。
//
// 这些值只存在于当前进程，不写入设置文件：HP/MP/TP 本身属于存档数据，
// 跨重启继续写回会与读档后的新数值冲突。
type BattleStatValues = {
  hp: number;
  mp: number;
  tp: number;
};

type BattleStatLock = Partial<BattleStatValues>;

type BattleRowKind = "actor" | "enemy";

const locks = new Map<string, BattleStatLock>();
let timer: ReturnType<typeof setInterval> | null = null;

function keyOf(kind: BattleRowKind, id: number): string {
  return `${kind}:${id}`;
}

function isBattleScene(): boolean {
  try {
    return (
      typeof SceneManager !== "undefined" &&
      !!SceneManager &&
      !!SceneManager._scene &&
      typeof Scene_Battle !== "undefined" &&
      SceneManager._scene instanceof Scene_Battle
    );
  } catch (error: any) {
    return false;
  }
}

function readMember(kind: BattleRowKind, id: number): any {
  try {
    if (kind === "actor") {
      if (typeof $gameActors !== "undefined" && $gameActors) {
        const actor =
          typeof $gameActors.actor === "function"
            ? $gameActors.actor(id)
            : null;

        if (actor) {
          return actor;
        }
      }

      if (typeof $gameParty !== "undefined" && $gameParty) {
        return (
          $gameParty
            .members()
            .find((member: any) => Number(member.actorId()) === id) || null
        );
      }

      return null;
    }

    if (typeof $gameTroop === "undefined" || !$gameTroop) {
      return null;
    }

    return $gameTroop.members()[id] || null;
  } catch (error: any) {
    return null;
  }
}

function applyLock(kind: BattleRowKind, id: number, lock: BattleStatLock) {
  const member = readMember(kind, id);

  if (!member) {
    return false;
  }

  let changed = false;

  try {
    if (typeof lock.hp === "number" && member.hp !== lock.hp) {
      member.setHp(lock.hp);
      changed = true;
    }

    if (typeof lock.mp === "number" && member.mp !== lock.mp) {
      member.setMp(lock.mp);
      changed = true;
    }

    if (typeof lock.tp === "number" && member.tp !== lock.tp) {
      member.setTp(lock.tp);
      changed = true;
    }
  } catch (error: any) {
    return false;
  }

  return changed;
}

function schedule() {
  if (locks.size === 0) {
    stop();
    return;
  }

  if (timer) {
    return;
  }

  if (
    typeof window === "undefined" ||
    typeof window.setInterval !== "function"
  ) {
    return;
  }

  timer = window.setInterval(() => applyBattleStatLocks(), 500);
}

function stop() {
  if (!timer) {
    return;
  }

  if (
    typeof window !== "undefined" &&
    typeof window.clearInterval === "function"
  ) {
    window.clearInterval(timer);
  }

  timer = null;
}

export function hasBattleStatLocks(): boolean {
  return locks.size > 0;
}

export function isBattleStatLocked(kind: string, id: unknown): boolean {
  const normalized = kind === "enemy" ? "enemy" : "actor";
  const numericId = Number(id);

  return Number.isInteger(numericId) && locks.has(keyOf(normalized, numericId));
}

export function getBattleStatLock(
  kind: string,
  id: unknown,
): BattleStatLock | null {
  const normalized = kind === "enemy" ? "enemy" : "actor";
  const numericId = Number(id);
  const lock = locks.get(keyOf(normalized, numericId));

  return lock ? { ...lock } : null;
}

export function toggleBattleStatLock(
  kind: string,
  id: unknown,
  values?: Partial<BattleStatValues>,
): boolean {
  const normalized = kind === "enemy" ? "enemy" : "actor";
  const numericId = Number(id);

  if (!Number.isInteger(numericId) || numericId < 0) {
    return false;
  }

  const key = keyOf(normalized, numericId);

  if (locks.has(key)) {
    locks.delete(key);
    schedule();
    return false;
  }

  const member = readMember(normalized, numericId);
  const source = values || member;
  const lock: BattleStatLock = {};

  if (source && Number.isFinite(Number(source.hp))) {
    lock.hp = Number(source.hp);
  }
  if (source && Number.isFinite(Number(source.mp))) {
    lock.mp = Number(source.mp);
  }
  if (source && Number.isFinite(Number(source.tp))) {
    lock.tp = Number(source.tp);
  }

  locks.set(key, lock);
  schedule();
  applyLock(normalized, numericId, lock);

  return true;
}

export function clearBattleStatLocks(kind?: string) {
  if (kind === "actor" || kind === "enemy") {
    for (const key of [...locks.keys()]) {
      if (key.startsWith(`${kind}:`)) {
        locks.delete(key);
      }
    }
  } else {
    locks.clear();
  }

  schedule();
}

export function applyBattleStatLocks(): boolean {
  if (locks.size === 0) {
    stop();
    return false;
  }

  // 敌方成员只在战斗中有效；离开战斗后自动清掉敌方锁。
  if (!isBattleScene()) {
    for (const key of [...locks.keys()]) {
      if (key.startsWith("enemy:")) {
        locks.delete(key);
      }
    }
  }

  let changed = false;

  for (const [key, lock] of [...locks]) {
    const [kindText, idText] = key.split(":");
    const kind = kindText === "enemy" ? "enemy" : "actor";
    const id = Number(idText);

    if (applyLock(kind, id, lock)) {
      changed = true;
    }
  }

  schedule();

  return changed;
}
