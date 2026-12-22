import { Alert } from "../AlertHelper.js";
import { subscribeGameData } from "../GameDataState.js";
import { requireGameReady } from "../GameState.js";
import { registerEngineHandler, callEngine } from "../EngineBridge.js";
import { isChildCheatWindow } from "../WindowRole.js";
import {
  publishEngineState,
  registerEngineStateApplier,
  registerEngineStateProvider,
} from "../EngineStateSync.js";
import { t } from "../strings.js";
import { GeneralCheat } from "./general.js";
import { normalizePercent, percentOfMax } from "../battle/BattlePercent.js";

export class BattleCheat {
  declare static canEncounterBackups: WeakMap<any, any>;
  declare static encounterCountBackups: WeakMap<any, any>;
  declare static disableRandomEncounter: boolean;
  declare static freezeEncounterCount: boolean;
  declare static gameStateHooksInstalled: boolean;
  declare static oneHitKill: boolean;
  declare static executeHpDamageBackup: any;

  static recover(member: any) {
    member.setHp(member.mhp);
    member.setMp(member.mmp);
    // 不恢复 TP：部分游戏把 TP 当其它数值（例如欲望值）使用。
  }

  static recoverAllEnemy() {
    if (!requireGameReady(t("features.recoverEnemy"))) return;

    for (const member of $gameTroop.members()) {
      this.recover(member);
    }

    Alert.success(t("alerts.recoveredEnemies"));
  }

  static recoverAllParty() {
    if (!requireGameReady(t("features.recoverParty"))) return;

    for (const member of $gameParty.members()) {
      this.recover(member);
    }

    Alert.success(t("alerts.recoveredParty"));
  }

  static fillTpAllEnemy() {
    if (!requireGameReady(t("features.fillEnemyTp"))) return;

    for (const member of $gameTroop.members()) {
      member.setTp(member.maxTp());
    }

    Alert.success(t("alerts.filledEnemyTp"));
  }

  static fillTpAllParty() {
    if (!requireGameReady(t("features.fillPartyTp"))) return;

    for (const member of $gameParty.members()) {
      member.setTp(member.maxTp());
    }

    Alert.success(t("alerts.filledPartyTp"));
  }

  static fillMpAllEnemy() {
    if (!requireGameReady(t("features.fillEnemyMp"))) return;

    for (const member of $gameTroop.members()) {
      member.setMp(member.mmp);
    }

    Alert.success(t("alerts.filledEnemyMp"));
  }

  static fillMpAllParty() {
    if (!requireGameReady(t("features.fillPartyMp"))) return;

    for (const member of $gameParty.members()) {
      member.setMp(member.mmp);
    }

    Alert.success(t("alerts.filledPartyMp"));
  }

  static changeAllEnemyMp(newMp: number) {
    if (!requireGameReady(t("features.modifyEnemyMp"))) return;

    for (const member of $gameTroop.members()) {
      member.setMp(Math.max(0, Number(newMp) || 0));
    }

    Alert.success(t("alerts.enemyMpSet", { mp: newMp }));
  }

  static changeAllPartyMp(newMp: number) {
    if (!requireGameReady(t("features.modifyPartyMp"))) return;

    for (const member of $gameParty.members()) {
      member.setMp(Math.max(0, Number(newMp) || 0));
    }

    Alert.success(t("alerts.partyMpSet", { mp: newMp }));
  }

  static changeAllEnemyTp(newTp: number) {
    if (!requireGameReady(t("features.modifyEnemyTp"))) return;

    for (const member of $gameTroop.members()) {
      if (typeof member.setTp === "function") {
        member.setTp(Math.max(0, Number(newTp) || 0));
      }
    }

    Alert.success(t("alerts.enemyTpSet", { tp: newTp }));
  }

  static changeAllPartyTp(newTp: number) {
    if (!requireGameReady(t("features.modifyPartyTp"))) return;

    for (const member of $gameParty.members()) {
      if (typeof member.setTp === "function") {
        member.setTp(Math.max(0, Number(newTp) || 0));
      }
    }

    Alert.success(t("alerts.partyTpSet", { tp: newTp }));
  }

  static clearAllEnemyStates() {
    if (!requireGameReady(t("features.clearEnemyStates"))) return;

    for (const member of $gameTroop.members()) {
      if (typeof member.clearStates === "function") {
        member.clearStates();
      }
    }

    Alert.success(t("alerts.enemyStatesCleared"));
  }

  static clearAllPartyStates() {
    if (!requireGameReady(t("features.clearPartyStates"))) return;

    for (const member of $gameParty.members()) {
      if (typeof member.clearStates === "function") {
        member.clearStates();
      }
    }

    Alert.success(t("alerts.partyStatesCleared"));
  }

  static changeAllEnemyHealth(newHp: any) {
    if (!requireGameReady(t("features.modifyEnemyHp"))) return;

    for (const member of $gameTroop.members()) {
      member.setHp(newHp);
    }

    Alert.success(t("alerts.enemyHpSet", { hp: newHp }));
  }

  static changeAllPartyHealth(newHp: any) {
    if (!requireGameReady(t("features.modifyPartyHp"))) return;

    for (const member of $gameParty.members()) {
      member.setHp(newHp);
    }

    Alert.success(t("alerts.partyHpSet", { hp: newHp }));
  }

  static changeAllEnemyHealthPercent(percent: any) {
    if (!requireGameReady(t("features.modifyEnemyHp"))) return false;

    const normalized = normalizePercent(percent);

    if (normalized === null) {
      Alert.warn(t("alerts.percentInvalid"));
      return false;
    }

    for (const member of $gameTroop.members()) {
      member.setHp(percentOfMax(member.mhp, normalized));
    }

    Alert.success(t("alerts.enemyHpPercentSet", { percent: normalized }));
    return true;
  }

  static changeAllPartyHealthPercent(percent: any) {
    if (!requireGameReady(t("features.modifyPartyHp"))) return false;

    const normalized = normalizePercent(percent);

    if (normalized === null) {
      Alert.warn(t("alerts.percentInvalid"));
      return false;
    }

    for (const member of $gameParty.members()) {
      member.setHp(percentOfMax(member.mhp, normalized));
    }

    Alert.success(t("alerts.partyHpPercentSet", { percent: normalized }));
    return true;
  }

  static canExecuteBattleEndProcess() {
    return (
      SceneManager._scene &&
      SceneManager._scene instanceof Scene_Battle &&
      BattleManager._phase !== "battleEnd"
    );
  }

  static encounterBattle() {
    if (!requireGameReady(t("features.encounterBattle"))) return;

    $gamePlayer._encounterCount = 0;
  }

  static setOneHitKill(enabled?: boolean) {
    const next =
      enabled === undefined ? !this.isOneHitKillEnabled() : !!enabled;

    this.oneHitKill = next;

    if (isChildCheatWindow()) {
      callEngine("setOneHitKill", next);
    } else {
      this.applyOneHitKillPatch();
    }

    if (next) {
      Alert.success(t("alerts.oneHitKillEnabled"));
    } else {
      Alert.info(t("alerts.oneHitKillDisabled"));
    }

    publishEngineState();

    return next;
  }

  static toggleOneHitKill() {
    return this.setOneHitKill(!this.isOneHitKillEnabled());
  }

  static isOneHitKillEnabled() {
    return !!this.oneHitKill;
  }

  // 只接管 Game_Action.executeHpDamage：玩家角色攻击敌人且伤害为正时，
  // 把伤害抬到目标当前 HP，保留引擎的伤害数字 / 动画流程。
  static applyOneHitKillPatch() {
    // 原型补丁只能由游戏窗口安装；子窗口关闭后函数会失效。
    if (isChildCheatWindow()) {
      return false;
    }

    if (typeof Game_Action === "undefined" || !Game_Action.prototype) {
      return false;
    }

    if (!this.executeHpDamageBackup) {
      this.executeHpDamageBackup = Game_Action.prototype.executeHpDamage;
    }

    if (!this.isOneHitKillEnabled()) {
      if (this.executeHpDamageBackup) {
        Game_Action.prototype.executeHpDamage = this.executeHpDamageBackup;
      }
      return true;
    }

    const original = this.executeHpDamageBackup;

    Game_Action.prototype.executeHpDamage = function (target: any, value: any) {
      const subject =
        typeof this.subject === "function" ? this.subject() : null;
      const isActorAttack =
        typeof Game_Actor !== "undefined" && subject instanceof Game_Actor;
      const isEnemyTarget =
        typeof Game_Enemy !== "undefined" && target instanceof Game_Enemy;

      if (
        isActorAttack &&
        isEnemyTarget &&
        target &&
        typeof target.hp === "number" &&
        Number(value) > 0
      ) {
        value = Math.max(Number(value), target.hp);
      }

      return original.call(this, target, value);
    };

    return true;
  }

  static victory() {
    if (this.canExecuteBattleEndProcess()) {
      $gameTroop.members().forEach((enemy: any) => {
        enemy.addNewState(enemy.deathStateId());
      });
      BattleManager.processVictory();
      Alert.success(t("alerts.victory"));
      return true;
    }
    return false;
  }

  static defeat() {
    if (this.canExecuteBattleEndProcess()) {
      $gameParty.members().forEach((actor: any) => {
        actor.addNewState(actor.deathStateId());
      });
      BattleManager.processDefeat();
      Alert.success(t("alerts.defeat"));
      return true;
    }
    return false;
  }

  static escape() {
    if (this.canExecuteBattleEndProcess()) {
      // processEscape 内部已经会 performEscape + playEscape，
      // 这里再手动调用会重复播放动画 / 音效。
      // _preemptive = true 让 MV/MZ 的逃跑判定直接成功，
      // 否则「强制逃跑」仍会被 _escapeRatio 的随机数拦住。
      const previousPreemptive = BattleManager._preemptive;

      BattleManager._preemptive = true;

      try {
        BattleManager.processEscape();
      } finally {
        BattleManager._preemptive = previousPreemptive;
      }

      Alert.success(t("alerts.escape"));
      return true;
    }
    return false;
  }

  static abort() {
    if (this.canExecuteBattleEndProcess()) {
      // processAbort 内部同样会播放逃跑音效并设置 _escaped
      BattleManager.processAbort();
      Alert.success(t("alerts.abort"));
      return true;
    }
    return false;
  }

  static getCanEncounterBackups() {
    if (!this.canEncounterBackups) {
      this.canEncounterBackups = new WeakMap();
    }

    return this.canEncounterBackups;
  }

  // 只替换当前 $gamePlayer 实例上的方法，原始方法按实例记录在 WeakMap 里。
  // 读档 / 新游戏会换一个 Game_Player，旧实例的备份自然失效，不会把
  // 旧函数错误地装到新实例上。
  static applyRandomEncounterPatch() {
    // 只允许游戏窗口改写 $gamePlayer.canEncounter。
    if (isChildCheatWindow()) {
      return false;
    }

    const player = typeof $gamePlayer !== "undefined" ? $gamePlayer : null;

    if (!player || typeof player.canEncounter !== "function") {
      return false;
    }

    const backups = this.getCanEncounterBackups();

    if (!backups.has(player)) {
      backups.set(player, player.canEncounter);
    }

    player.canEncounter = function () {
      return false;
    };

    return true;
  }

  static restoreRandomEncounterPatch() {
    if (isChildCheatWindow()) {
      return false;
    }

    const player = typeof $gamePlayer !== "undefined" ? $gamePlayer : null;

    if (!player) {
      return false;
    }

    const backups = this.getCanEncounterBackups();

    if (backups.has(player)) {
      player.canEncounter = backups.get(player);
      backups.delete(player);
    }

    return true;
  }

  static setDisableRandomEncounter(disabled: any) {
    if (!requireGameReady(t("features.toggleRandomEncounter"))) {
      return false;
    }

    this.disableRandomEncounter = !!disabled;

    if (isChildCheatWindow()) {
      callEngine("setDisableRandomEncounter", this.disableRandomEncounter);
      return this.disableRandomEncounter;
    }

    const applied = this.disableRandomEncounter
      ? this.applyRandomEncounterPatch()
      : this.restoreRandomEncounterPatch();

    publishEngineState();

    return applied;
  }

  static toggleDisableRandomEncounter() {
    return this.setDisableRandomEncounter(!this.isDisableRandomEncounter());
  }

  static isDisableRandomEncounter() {
    return !!this.disableRandomEncounter;
  }

  static getEncounterSteps(): number {
    try {
      if (isChildCheatWindow()) {
        const remote = Number(callEngine("getEncounterSteps"));

        return Number.isFinite(remote) && remote > 0 ? Math.floor(remote) : 30;
      }

      const value = Number($gameSystem && $gameSystem._encounterSteps);

      return Number.isFinite(value) && value > 0 ? Math.floor(value) : 30;
    } catch (error: any) {
      return 30;
    }
  }

  static setEncounterSteps(steps: number): boolean {
    if (!requireGameReady(t("features.encounterSteps"))) {
      return false;
    }

    const value = Math.floor(Number(steps));

    if (!Number.isFinite(value) || value < 1 || value > 9999) {
      Alert.warn(t("alerts.encounterStepsInvalid"));
      return false;
    }

    if (isChildCheatWindow()) {
      callEngine("setEncounterSteps", value);
      return true;
    }

    try {
      if (!$gameSystem) {
        return false;
      }

      $gameSystem._encounterSteps = value;

      if ($gamePlayer && typeof $gamePlayer.makeEncounterCount === "function") {
        $gamePlayer.makeEncounterCount();
      }

      Alert.success(t("alerts.encounterStepsSet", { steps: value }));
      publishEngineState();
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 设置遇敌步数失败", error);
      Alert.error(t("alerts.encounterStepsFailed"), error);
      return false;
    }
  }

  static getEncounterCountBackups() {
    if (!this.encounterCountBackups) {
      this.encounterCountBackups = new WeakMap();
    }

    return this.encounterCountBackups;
  }

  // 冻结只替换当前 Game_Player 实例的 updateEncounterCount，读档换实例后
  // 旧补丁随实例一起丢弃，由 syncAfterGameChange() 重新应用。
  static applyEncounterCountFreeze() {
    if (isChildCheatWindow()) {
      return false;
    }

    const player = typeof $gamePlayer !== "undefined" ? $gamePlayer : null;

    if (!player || typeof player.updateEncounterCount !== "function") {
      return false;
    }

    const backups = this.getEncounterCountBackups();

    if (!backups.has(player)) {
      backups.set(player, player.updateEncounterCount);
    }

    player.updateEncounterCount = function () {};

    return true;
  }

  static restoreEncounterCountFreeze() {
    if (isChildCheatWindow()) {
      return false;
    }

    const player = typeof $gamePlayer !== "undefined" ? $gamePlayer : null;

    if (!player) {
      return false;
    }

    const backups = this.getEncounterCountBackups();

    if (backups.has(player)) {
      player.updateEncounterCount = backups.get(player);
      backups.delete(player);
    }

    return true;
  }

  static setFreezeEncounterCount(frozen: boolean) {
    if (!requireGameReady(t("features.freezeEncounterCount"))) {
      return false;
    }

    this.freezeEncounterCount = !!frozen;

    if (isChildCheatWindow()) {
      callEngine("setFreezeEncounterCount", this.freezeEncounterCount);
      return this.freezeEncounterCount;
    }

    const applied = this.freezeEncounterCount
      ? this.applyEncounterCountFreeze()
      : this.restoreEncounterCountFreeze();

    if (applied) {
      Alert.success(
        this.freezeEncounterCount
          ? t("alerts.encounterFrozen")
          : t("alerts.encounterUnfrozen"),
      );
    }

    publishEngineState();

    return applied;
  }

  static toggleFreezeEncounterCount() {
    return this.setFreezeEncounterCount(!this.isEncounterCountFrozen());
  }

  static isEncounterCountFrozen() {
    return !!this.freezeEncounterCount;
  }

  // 读档 / 新游戏后重新套用「不跨存档」以外的状态：
  //  - 无敌状态按 actorId 记录，猴补丁挂在当时的角色实例上；换实例后
  //    syncGodModeInterval() 会丢弃过期记录，避免 UI 误报「已开启」；
  //  - 禁止随机遇敌是玩家主动开的全局开关，需要 patch 到新的 $gamePlayer。
  static syncAfterGameChange() {
    // 子窗口不在这里读写引擎状态；游戏窗口自己的 GameDataState 钩子会处理。
    if (isChildCheatWindow()) {
      return;
    }

    try {
      GeneralCheat.syncGodModeInterval();

      if (this.isDisableRandomEncounter()) {
        this.applyRandomEncounterPatch();
      }

      if (this.isEncounterCountFrozen()) {
        this.applyEncounterCountFreeze();
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 同步游戏状态失败", error);
    }
  }

  // 读档 / 新游戏 / 地图切换 / 战斗结束都通过 GameDataState 统一通知；
  // 面板刷新不再各自包一层 DataManager.setupNewGame（两套猴补丁会互相嵌套）。
  static installGameStateHooks() {
    // 子窗口只通过 GameDataState 的事件桥刷新面板，不安装引擎钩子。
    if (isChildCheatWindow()) {
      return false;
    }

    if (this.gameStateHooksInstalled) {
      return true;
    }

    this.gameStateHooksInstalled = true;
    subscribeGameData(() => {
      this.syncAfterGameChange();
    });

    return true;
  }
}

// 游戏窗口里的实际补丁开关；子窗口通过 EngineBridge 调到这里。
registerEngineHandler("setOneHitKill", (enabled) => {
  BattleCheat.oneHitKill = !!enabled;
  BattleCheat.applyOneHitKillPatch();
  publishEngineState();
});

registerEngineHandler("setDisableRandomEncounter", (enabled) => {
  BattleCheat.disableRandomEncounter = !!enabled;

  if (BattleCheat.disableRandomEncounter) {
    BattleCheat.applyRandomEncounterPatch();
  } else {
    BattleCheat.restoreRandomEncounterPatch();
  }

  publishEngineState();
});

registerEngineHandler("setFreezeEncounterCount", (frozen) => {
  BattleCheat.freezeEncounterCount = !!frozen;

  if (BattleCheat.freezeEncounterCount) {
    BattleCheat.applyEncounterCountFreeze();
  } else {
    BattleCheat.restoreEncounterCountFreeze();
  }

  publishEngineState();
});

registerEngineHandler("setEncounterSteps", (steps) => {
  BattleCheat.setEncounterSteps(steps);
});

registerEngineHandler("getEncounterSteps", () =>
  BattleCheat.getEncounterSteps(),
);

registerEngineStateProvider("battle", () => ({
  oneHitKill: BattleCheat.isOneHitKillEnabled(),
  disableRandomEncounter: BattleCheat.isDisableRandomEncounter(),
  freezeEncounterCount: BattleCheat.isEncounterCountFrozen(),
}));

registerEngineStateApplier("battle", (state) => {
  BattleCheat.oneHitKill = !!state.oneHitKill;
  BattleCheat.disableRandomEncounter = !!state.disableRandomEncounter;
  BattleCheat.freezeEncounterCount = !!state.freezeEncounterCount;
});
