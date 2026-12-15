import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import { requireGameReady } from "../GameState.js";
import { t } from "../strings.js";

export class SpeedCheat {
  // 固定速度定时器。显式声明为类字段，便于 TypeScript 识别；NW.js >= 0.44
  // 已支持类字段语法，不再使用旧版的动态赋值写法。
  static fixed: ReturnType<typeof setInterval> | undefined = undefined;

  // 「强力锁定」：除了 1 秒一次写回，还在每一帧更新玩家移动速度。
  // 部分游戏会在 updateMove / 事件里把速度改回去，只靠定时器会看到
  // 角色走一步快、一步慢。这里在 Game_Player.update 之后补写一次。
  static forceFixed = false;
  static forceTargetSpeed = 4;
  static forcePatchInstalled = false;

  static isFixed() {
    return !!SpeedCheat.fixed;
  }

  static isForceFixed() {
    return !!SpeedCheat.forceFixed;
  }

  static setFixSpeedInterval(speed: any) {
    if (SpeedCheat.isFixed()) {
      SpeedCheat.removeFixSpeedInterval();
    }

    SpeedCheat.forceTargetSpeed = speed;
    SpeedCheat.fixed = setInterval(() => {
      SpeedCheat.__setSpeed(speed);
    }, 1000);
  }

  static removeFixSpeedInterval() {
    if (SpeedCheat.isFixed()) {
      clearInterval(SpeedCheat.fixed);
      SpeedCheat.fixed = undefined;
    }
  }

  static applyForceSpeedPatch(speed: any) {
    SpeedCheat.forceTargetSpeed = speed;
    SpeedCheat.forceFixed = true;

    if (SpeedCheat.forcePatchInstalled) {
      return true;
    }

    if (typeof Game_Player === "undefined" || !Game_Player.prototype) {
      return false;
    }

    const original = Game_Player.prototype.update;

    if (typeof original !== "function") {
      return false;
    }

    SpeedCheat.__forceOriginalUpdate = original;

    const patched = function (this: any) {
      const result = original.apply(this, arguments);

      if (
        SpeedCheat.forceFixed &&
        typeof $gamePlayer !== "undefined" &&
        this === $gamePlayer
      ) {
        const target = SpeedCheat.forceTargetSpeed;

        if (this._moveSpeed !== target) {
          this._moveSpeed = target;
        }

        if (this._realMoveSpeed !== target) {
          this._realMoveSpeed = target;
        }
      }

      return result;
    };

    (patched as any).__cheatForceSpeed = true;
    Game_Player.prototype.update = patched;
    SpeedCheat.forcePatchInstalled = true;

    return true;
  }

  static disableForceSpeedPatch() {
    SpeedCheat.forceFixed = false;

    if (!SpeedCheat.forcePatchInstalled) {
      return;
    }

    // 只撤销自己安装的补丁；如果补丁已被其他插件替换，就不要回写旧函数，
    // 否则会把别人的修改一起丢掉。
    if (
      typeof Game_Player !== "undefined" &&
      Game_Player.prototype &&
      (Game_Player.prototype.update as any).__cheatForceSpeed
    ) {
      const original = SpeedCheat.__forceOriginalUpdate;

      if (typeof original === "function") {
        Game_Player.prototype.update = original;
      }
    }

    SpeedCheat.forcePatchInstalled = false;
  }

  static __forceOriginalUpdate: any = null;

  static setForceFixed(force: any, speed: any) {
    if (!force) {
      SpeedCheat.disableForceSpeedPatch();
      return;
    }

    SpeedCheat.applyForceSpeedPatch(speed);
  }

  static __setSpeed(speed: any) {
    if ($gamePlayer) {
      $gamePlayer.setMoveSpeed(speed);

      // 启动时 Game_Player 可能还没定义，补丁没装上；等玩家实例出现后
      // 由定时器再补一次。
      if (SpeedCheat.forceFixed && !SpeedCheat.forcePatchInstalled) {
        SpeedCheat.applyForceSpeedPatch(speed);
      }
    }
  }

  static setSpeed(speed: any, fixed = false, force = false) {
    if (!requireGameReady(t("features.modifyMoveSpeed"))) {
      return;
    }

    SpeedCheat.__setSpeed(speed);

    if (fixed) {
      SpeedCheat.setFixSpeedInterval(speed);
      SpeedCheat.setForceFixed(!!force, speed);
    } else {
      SpeedCheat.removeFixSpeedInterval();
      SpeedCheat.disableForceSpeedPatch();
    }
  }

  static __writeSettings(speed: any, fixed: any, force = false) {
    const storage = new KeyValueStorage(getCheatSettingsPath("speed.json"));

    storage.setItem(
      "data",
      JSON.stringify({ speed: speed, fixed: fixed, force: !!force }),
    );
  }

  static __readSettings() {
    const storage = new KeyValueStorage(getCheatSettingsPath("speed.json"));

    const json = storage.getItem("data");

    if (!json) {
      return;
    }

    let data;
    try {
      data = JSON.parse(json);
    } catch (e) {
      return;
    }

    // 与 GeneralPanel 的移动速度滑块保持一致（1-10）。
    // 只校验 isFinite 不够：0 / 负数 / 1e9 也会被接受，固定速度定时器
    // 每秒把角色速度设成这些值，轻则角色瞬移，重则游戏逻辑异常。
    if (typeof data.speed !== "number" || !Number.isFinite(data.speed)) {
      return;
    }

    if (data.speed < 1 || data.speed > 10) {
      return;
    }

    if (data.fixed) {
      // 启动阶段游戏数据可能还没创建：先启动定时器，__setSpeed 会等
      // $gamePlayer 出现后再套用，保持“固定速度”跨读档生效的旧行为。
      SpeedCheat.setFixSpeedInterval(data.speed);

      if (data.force) {
        SpeedCheat.applyForceSpeedPatch(data.speed);
      }
    }
  }
}
