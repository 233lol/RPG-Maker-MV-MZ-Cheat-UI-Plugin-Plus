import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import { requireGameReady } from "../GameState.js";
import { t } from "../strings.js";

export class SpeedCheat {
  // 固定速度定时器。显式声明为类字段，便于 TypeScript 识别；NW.js >= 0.44
  // 已支持类字段语法，不再使用旧版的动态赋值写法。
  static fixed: ReturnType<typeof setInterval> | undefined = undefined;

  static isFixed() {
    return !!SpeedCheat.fixed;
  }

  static setFixSpeedInterval(speed) {
    if (SpeedCheat.isFixed()) {
      SpeedCheat.removeFixSpeedInterval();
    }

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

  static __setSpeed(speed) {
    if ($gamePlayer) {
      $gamePlayer.setMoveSpeed(speed);
    }
  }

  static setSpeed(speed, fixed = false) {
    if (!requireGameReady(t("features.modifyMoveSpeed"))) {
      return;
    }

    SpeedCheat.__setSpeed(speed);

    if (fixed) {
      SpeedCheat.setFixSpeedInterval(speed);
    } else {
      SpeedCheat.removeFixSpeedInterval();
    }
  }

  static __writeSettings(speed, fixed) {
    const storage = new KeyValueStorage(getCheatSettingsPath("speed.json"));

    storage.setItem("data", JSON.stringify({ speed: speed, fixed: fixed }));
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
    }
  }
}
