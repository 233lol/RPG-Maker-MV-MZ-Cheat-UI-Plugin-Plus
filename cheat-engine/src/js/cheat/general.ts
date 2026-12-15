import { Alert } from "../AlertHelper.js";
import { requireGameReady } from "../GameState.js";
import { registerEngineHandler, callEngine } from "../EngineBridge.js";
import { isChildCheatWindow } from "../WindowRole.js";
import {
  publishEngineState,
  registerEngineStateApplier,
  registerEngineStateProvider,
} from "../EngineStateSync.js";
import { t } from "../strings.js";

function actorById(actorId: any): any {
  try {
    if (
      typeof $gameActors === "undefined" ||
      !$gameActors ||
      typeof $gameActors.actor !== "function"
    ) {
      return null;
    }

    return $gameActors.actor(Number(actorId)) || null;
  } catch (error: any) {
    return null;
  }
}

export class GeneralCheat {
  declare static godModeMap: Map<number, any>;
  declare static godModeInterval: ReturnType<typeof setInterval> | undefined;

  // will be replaced from main component
  static toggleCheatModal(_componentName: string | null = null) {}

  static openFeatureFinder() {}

  static openCheatModal(
    _componentName: string | null = null,
    _props: Record<string, unknown> | null = null,
  ) {}

  static closeCheatModal() {}

  static toggleNoClip(notify = false) {
    // 键盘监听在 app 挂载时就绑定了，读档 / 加载转圈（MZ 还要初始化 effekseer
    // WASM）这段窗口里 $gamePlayer 还不存在，直接取属性会抛错。
    if (!requireGameReady(t("features.toggleNoClip"))) {
      return;
    }

    $gamePlayer._through = !$gamePlayer._through;

    if (notify) {
      Alert.success(t("alerts.noClipState", { value: $gamePlayer._through }));
    }
  }

  // 无敌状态存在静态 Map 上，用 actorId 做 key，并额外记录「打补丁时的那个实例」。
  //
  // 原来用 Game_Actor 实例做 key 有两个问题：
  //  1. 泄漏：DataManager.setupNewGame() / 读档都会重建 Game_Actor，旧实例被
  //     Map 强引用、永远不释放，getGodModeOnActorIds() 还会遍历到僵尸条目。
  //  2. 状态说谎：实例换掉后 Map 里的 godMode 仍是 true，但猴补丁打在旧实例上，
  //     新实例并没有被保护 —— UI 显示「无敌」而实际不生效。
  //
  // 改用 actorId 做 key 后条目数有上界（不会无界增长），取用时校验实例是否还是
  // 同一个，不是就丢弃重建。
  // 注意：无敌本来就不跨存档 —— 猴补丁挂在实例上，读档后实例重建就没了。
  // 这里显式重置为「未开启」，而不是留着骗人的 flag。
  static getGodModeMap() {
    if (!this.godModeMap) {
      this.godModeMap = new Map();
    }

    return this.godModeMap;
  }

  static getGodModeData(actor: any) {
    if (!(actor instanceof Game_Actor)) {
      return null;
    }

    const actorId = actor._actorId;
    const map = this.getGodModeMap();
    const cached = map.get(actorId);

    if (cached && cached.actor === actor) {
      return cached;
    }

    const data = {
      actor: actor,
      actorId: actorId,
      godMode: false,
    };

    map.set(actorId, data);

    return data;
  }

  // 当前真正开启了无敌的角色实例。
  // 读档 / 新游戏会重建 Game_Actor，旧实例上的猴补丁已经无效；
  // 这里顺手清掉过期条目（无敌本来就不跨存档）。
  static getGodModeActors() {
    const ret: any[] = [];
    const map = this.getGodModeMap();

    for (const [actorId, data] of map) {
      if (!data.godMode || !data.actor) {
        continue;
      }

      let liveActor: any = null;

      try {
        if (typeof $gameActors !== "undefined" && $gameActors) {
          liveActor = $gameActors.actor(actorId);
        }
      } catch (error: any) {
        liveActor = null;
      }

      if (liveActor && liveActor !== data.actor) {
        map.delete(actorId);
        continue;
      }

      ret.push(data.actor);
    }

    return ret;
  }

  static getGodModeOnActorIds() {
    return this.getGodModeActors().map((actor) => actor._actorId);
  }

  // 共享的 1s 回血 / 回蓝 / 回 TP 定时器。
  // 原来每个开启无敌的角色各起一个 setInterval，N 个角色就是 N 个定时器，
  // 各自调用 gainHp() → refresh()。改为单个定时器遍历所有开启的角色，
  // 全员关闭时自动停掉。
  static syncGodModeInterval() {
    // 子窗口里的无敌状态只是 UI 记录；真正的猴子补丁和回血定时器
    // 由游戏窗口维护，避免在子窗口关闭后留下死函数。
    if (isChildCheatWindow()) {
      return;
    }

    if (this.getGodModeActors().length === 0) {
      if (this.godModeInterval) {
        clearInterval(this.godModeInterval);
        this.godModeInterval = undefined;
      }
      return;
    }

    if (this.godModeInterval) {
      return;
    }

    this.godModeInterval = setInterval(() => {
      const actors = GeneralCheat.getGodModeActors();

      if (actors.length === 0) {
        GeneralCheat.syncGodModeInterval();
        return;
      }

      for (const actor of actors) {
        actor.gainHp(actor.mhp);
        actor.gainMp(actor.mmp);
        actor.gainTp(actor.maxTp());
      }
    }, 1000);
  }

  static godModeOn(actor: any) {
    if (!(actor instanceof Game_Actor) || this.isGodMode(actor)) {
      return;
    }

    if (!requireGameReady(t("features.toggleGodMode"))) {
      return;
    }

    const godModeData = this.getGodModeData(actor);

    if (isChildCheatWindow()) {
      godModeData.godMode = true;
      // 由游戏窗口执行真正的猴子补丁，子窗口只记录 UI 状态。
      callEngine("godModeOn", actor._actorId);
      return;
    }

    godModeData.godMode = true;

    actor.gainHP_bkup = actor.gainHp;
    actor.gainHp = function (value: any) {
      value = actor.mhp;
      actor.gainHP_bkup(value);
    };

    actor.setHp_bkup = actor.setHp;
    actor.setHp = function (hp: any) {
      hp = actor.mhp;
      actor.setHp_bkup(hp);
    };

    actor.gainMp_bkup = actor.gainMp;
    actor.gainMp = function (value: any) {
      value = actor.mmp;
      actor.gainMp_bkup(value);
    };

    actor.setMp_bkup = actor.setMp;
    actor.setMp = function (mp: any) {
      mp = actor.mmp;
      actor.setMp_bkup(mp);
    };

    actor.gainTp_bkup = actor.gainTp;
    actor.gainTp = function (value: any) {
      value = actor.maxTp();
      actor.gainTp_bkup(value);
    };

    actor.setTp_bkup = actor.setTp;
    actor.setTp = function (tp: any) {
      tp = actor.maxTp();
      actor.setTp_bkup(tp);
    };

    actor.paySkillCost_bkup = actor.paySkillCost;
    actor.paySkillCost = function (_skill: any) {
      // do nothing
    };

    this.syncGodModeInterval();
    publishEngineState();
  }

  static godModeOff(actor: any) {
    if (!(actor instanceof Game_Actor) || !this.isGodMode(actor)) {
      return;
    }

    if (!requireGameReady(t("features.toggleGodMode"))) {
      return;
    }

    const godModeData = this.getGodModeData(actor);

    if (isChildCheatWindow()) {
      godModeData.godMode = false;
      callEngine("godModeOff", actor._actorId);
      return;
    }

    godModeData.godMode = false;

    if (actor.gainHP_bkup) {
      actor.gainHp = actor.gainHP_bkup;
      actor.setHp = actor.setHp_bkup;
      actor.gainMp = actor.gainMp_bkup;
      actor.setMp = actor.setMp_bkup;
      actor.gainTp = actor.gainTp_bkup;
      actor.setTp = actor.setTp_bkup;
      actor.paySkillCost = actor.paySkillCost_bkup;

      // 备份字段必须清掉：Game_Actor 会被 JsonEx 逐字段写进存档，
      // 不清的话存档里会残留这些函数字段（读档后变成 undefined）。
      delete actor.gainHP_bkup;
      delete actor.setHp_bkup;
      delete actor.gainMp_bkup;
      delete actor.setMp_bkup;
      delete actor.gainTp_bkup;
      delete actor.setTp_bkup;
      delete actor.paySkillCost_bkup;
    }

    this.syncGodModeInterval();
    publishEngineState();
  }

  static toggleGodMode(actor: any) {
    if (this.isGodMode(actor)) {
      this.godModeOff(actor);
    } else {
      this.godModeOn(actor);
    }
  }

  static isGodMode(actor: any) {
    const godModeData = this.getGodModeData(actor);
    return godModeData ? godModeData.godMode : false;
  }

  static isPartyGodMode(): boolean {
    if (isChildCheatWindow()) {
      return this.getGodModeOnActorIds().length > 0;
    }

    try {
      const members =
        typeof $gameParty !== "undefined" && $gameParty
          ? $gameParty.members()
          : [];

      return (
        Array.isArray(members) &&
        members.length > 0 &&
        members.every((actor: any) => this.isGodMode(actor))
      );
    } catch (error: any) {
      return false;
    }
  }

  static setPartyGodMode(enabled: boolean): boolean {
    if (!requireGameReady(t("features.toggleGodMode"))) {
      return false;
    }

    const next = !!enabled;

    if (isChildCheatWindow()) {
      callEngine("setPartyGodMode", next);
      return next;
    }

    try {
      const members =
        typeof $gameParty !== "undefined" && $gameParty
          ? $gameParty.members()
          : [];

      for (const actor of Array.isArray(members) ? members : []) {
        if (next) {
          this.godModeOn(actor);
        } else {
          this.godModeOff(actor);
        }
      }

      publishEngineState();
      Alert.success(
        next ? t("alerts.partyGodModeOn") : t("alerts.partyGodModeOff"),
      );

      return this.isPartyGodMode();
    } catch (error: any) {
      console.warn("[cheat plugin] 切换全队无敌失败", error);
      return false;
    }
  }

  static togglePartyGodMode(): boolean {
    return this.setPartyGodMode(!this.isPartyGodMode());
  }

  // 子窗口启动 / 游戏窗口状态变化时同步 UI 状态；不安装任何补丁。
  static hydrateGodModeState(actorIds: any) {
    const ids = new Set<number>();

    if (Array.isArray(actorIds)) {
      for (const id of actorIds) {
        const value = Number(id);

        if (Number.isInteger(value) && value > 0) {
          ids.add(value);
        }
      }
    }

    const map = this.getGodModeMap();

    for (const [actorId, data] of map) {
      if (!ids.has(actorId)) {
        data.godMode = false;
      }
    }

    for (const id of ids) {
      const actor = actorById(id);

      if (!actor) {
        continue;
      }

      const data = this.getGodModeData(actor);

      if (data) {
        data.godMode = true;
      }
    }
  }
}

// 游戏窗口里的实际无敌开关；子窗口通过 EngineBridge 调到这里。
registerEngineHandler("godModeOn", (actorId) => {
  const actor = actorById(actorId);

  if (actor) {
    GeneralCheat.godModeOn(actor);
  }
});

registerEngineHandler("godModeOff", (actorId) => {
  const actor = actorById(actorId);

  if (actor) {
    GeneralCheat.godModeOff(actor);
  }
});

registerEngineHandler("setPartyGodMode", (enabled) => {
  GeneralCheat.setPartyGodMode(!!enabled);
});

registerEngineStateProvider("god-mode", () => ({
  godModeActorIds: GeneralCheat.getGodModeOnActorIds(),
}));

registerEngineStateApplier("god-mode", (state) => {
  GeneralCheat.hydrateGodModeState(state.godModeActorIds);
});
