// 实用工具：图片 / 屏幕效果 / 音频通道 / 游戏计时器。
//
// 所有操作都直接调用引擎的 Game_Screen / AudioManager / Game_Timer 方法，
// 不修改引擎原型；读取时对缺失字段做默认值，兼容被插件改过的对象。
const SCREEN_EFFECTS = ["fade", "tone", "flash", "shake", "weather"];
const AUDIO_CHANNELS = ["bgm", "bgs", "me"];

function getScreen(): any {
  return typeof $gameScreen !== "undefined" && $gameScreen ? $gameScreen : null;
}

function getAudio(): any {
  return typeof AudioManager !== "undefined" && AudioManager
    ? AudioManager
    : null;
}

function getTimer(): any {
  return typeof $gameTimer !== "undefined" && $gameTimer ? $gameTimer : null;
}

function readPicture(screen: any, id: number): any {
  try {
    if (typeof screen.picture === "function") {
      return screen.picture(id);
    }
  } catch (error: any) {
    return null;
  }

  return null;
}

export class UtilityCheat {
  static listPictures(): Array<{
    id: number;
    name: string;
    x: number;
    y: number;
    origin: number;
    opacity: number;
  }> {
    const screen = getScreen();

    if (!screen) {
      return [];
    }

    const rows: any[] = [];

    for (let id = 1; id <= 100; id++) {
      const picture = readPicture(screen, id);

      if (!picture || !picture._name) {
        continue;
      }

      rows.push({
        id,
        name: String(picture._name),
        x: Number(picture._x) || 0,
        y: Number(picture._y) || 0,
        origin: Number(picture._origin) || 0,
        opacity: Number.isFinite(Number(picture._opacity))
          ? Number(picture._opacity)
          : 255,
      });
    }

    return rows;
  }

  static erasePicture(id: number): boolean {
    const screen = getScreen();
    const pictureId = Number(id);

    if (!screen || !Number.isInteger(pictureId) || pictureId <= 0) {
      return false;
    }

    try {
      screen.erasePicture(pictureId);
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 删除图片失败", error);
      return false;
    }
  }

  static eraseAllPictures(): boolean {
    const screen = getScreen();

    if (!screen) {
      return false;
    }

    try {
      if (typeof screen.clearPictures === "function") {
        screen.clearPictures();
      } else {
        for (const picture of this.listPictures()) {
          screen.erasePicture(picture.id);
        }
      }

      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 删除全部图片失败", error);
      return false;
    }
  }

  static getScreenEffects(): {
    fade: boolean;
    tone: boolean;
    flash: boolean;
    shake: boolean;
    weather: boolean;
  } {
    const screen = getScreen();

    if (!screen) {
      return {
        fade: false,
        tone: false,
        flash: false,
        shake: false,
        weather: false,
      };
    }

    const tone = Array.isArray(screen._tone) ? screen._tone : [];
    const toneActive = tone.some((value: any) => Number(value) !== 0);

    return {
      fade: Number(screen._brightness) !== 255,
      tone: toneActive,
      flash:
        Number(screen._flashDuration) > 0 ||
        (Array.isArray(screen._flashColor) &&
          Number(screen._flashColor[3]) > 0),
      shake:
        Number(screen._shakeDuration) > 0 || Number(screen._shakePower) > 0,
      weather:
        (typeof screen._weatherType === "string" &&
          screen._weatherType !== "none") ||
        Number(screen._weatherPower) > 0,
    };
  }

  static clearScreenEffect(kind: string): boolean {
    const screen = getScreen();

    if (!screen || !SCREEN_EFFECTS.includes(kind)) {
      return false;
    }

    const method = `clear${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;

    if (typeof screen[method] !== "function") {
      return false;
    }

    try {
      screen[method]();
      return true;
    } catch (error: any) {
      console.warn(`[cheat plugin] 清除屏幕效果 ${kind} 失败`, error);
      return false;
    }
  }

  static clearAllScreenEffects(): boolean {
    let changed = false;

    for (const kind of SCREEN_EFFECTS) {
      if (this.clearScreenEffect(kind)) {
        changed = true;
      }
    }

    return changed;
  }

  static getAudioState(): { bgm: string; bgs: string; me: string } {
    const audio = getAudio();

    if (!audio) {
      return { bgm: "", bgs: "", me: "" };
    }

    const nameOf = (track: any) =>
      track && typeof track.name === "string" ? track.name : "";

    return {
      bgm: nameOf(audio._currentBgm),
      bgs: nameOf(audio._currentBgs),
      me: nameOf(audio._currentMe),
    };
  }

  static stopAudio(kind: string): boolean {
    const audio = getAudio();

    if (!audio || !AUDIO_CHANNELS.includes(kind)) {
      return false;
    }

    const method = `stop${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;

    if (typeof audio[method] !== "function") {
      return false;
    }

    try {
      audio[method]();
      return true;
    } catch (error: any) {
      console.warn(`[cheat plugin] 停止 ${kind} 失败`, error);
      return false;
    }
  }

  static stopAllAudio(): boolean {
    const audio = getAudio();

    if (!audio) {
      return false;
    }

    try {
      if (typeof audio.stopAll === "function") {
        audio.stopAll();
      } else {
        for (const kind of AUDIO_CHANNELS) {
          this.stopAudio(kind);
        }
        if (typeof audio.stopSe === "function") {
          audio.stopSe();
        }
      }

      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 停止全部音频失败", error);
      return false;
    }
  }

  static getTimerState(): {
    seconds: number;
    frames: number;
    working: boolean;
  } {
    const timer = getTimer();

    if (!timer) {
      return { seconds: 0, frames: 0, working: false };
    }

    const frames = Number(timer._frames) || 0;

    return {
      seconds:
        typeof timer.seconds === "function"
          ? Number(timer.seconds()) || 0
          : Math.floor(frames / 60),
      frames,
      working:
        typeof timer.isWorking === "function"
          ? !!timer.isWorking()
          : !!timer._working,
    };
  }

  static setTimer(seconds: number, running: boolean): boolean {
    const timer = getTimer();
    const value = Math.floor(Number(seconds));

    if (!timer || !Number.isFinite(value) || value < 0) {
      return false;
    }

    const shouldRun = !!running && value > 0;
    const frames = value * 60;

    try {
      if (shouldRun && typeof timer.start === "function") {
        timer.start(frames);
      } else {
        if (typeof timer.stop === "function") {
          timer.stop();
        }
        timer._frames = frames;
        timer._working = false;
      }

      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 设置计时器失败", error);
      return false;
    }
  }

  static stopTimer(): boolean {
    const timer = getTimer();

    if (!timer) {
      return false;
    }

    try {
      if (typeof timer.stop === "function") {
        timer.stop();
      } else {
        timer._working = false;
      }

      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 停止计时器失败", error);
      return false;
    }
  }

  // 冻结后计时器仍显示剩余时间，但不再减少；关闭则清空帧数并从画面移除。
  static clearTimer(): boolean {
    const timer = getTimer();

    if (!timer) {
      return false;
    }

    try {
      if (typeof timer.stop === "function") {
        timer.stop();
      }

      timer._frames = 0;
      timer._working = false;

      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 关闭计时器失败", error);
      return false;
    }
  }
}
