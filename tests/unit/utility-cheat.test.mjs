import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { UtilityCheat } from "../../cheat-engine/www/cheat/js/UtilityCheat.js";

function reset() {
  for (const name of ["$gameScreen", "$gameTimer", "AudioManager"]) {
    delete globalThis[name];
  }

  const originalWarn = console.warn;
  console.warn = () => {};
  afterEachWarn = originalWarn;
}

let afterEachWarn = null;

beforeEach(reset);

afterEach(() => {
  if (afterEachWarn) {
    console.warn = afterEachWarn;
    afterEachWarn = null;
  }
});

test("listPictures / erasePicture：只列出有名字的图片", () => {
  const erased = [];
  const pictures = {
    1: { _name: "Cloud", _x: 10, _y: 20, _origin: 1, _opacity: 128 },
    2: { _name: "", _x: 0, _y: 0 },
    3: { _name: "Fog", _x: 5, _y: 6, _origin: 0, _opacity: 255 },
  };

  globalThis.$gameScreen = {
    picture(id) {
      return pictures[id] || null;
    },
    erasePicture(id) {
      erased.push(id);
    },
  };

  assert.deepEqual(UtilityCheat.listPictures(), [
    {
      id: 1,
      name: "Cloud",
      x: 10,
      y: 20,
      origin: 1,
      opacity: 128,
    },
    {
      id: 3,
      name: "Fog",
      x: 5,
      y: 6,
      origin: 0,
      opacity: 255,
    },
  ]);

  assert.equal(UtilityCheat.erasePicture(1), true);
  assert.deepEqual(erased, [1]);

  assert.equal(UtilityCheat.erasePicture(0), false);
  assert.equal(UtilityCheat.erasePicture("bad"), false);
});

test("eraseAllPictures：优先 clearPictures，缺失时逐个删除", () => {
  let cleared = 0;
  const erased = [];
  globalThis.$gameScreen = {
    picture(id) {
      return id <= 2 ? { _name: `P${id}` } : null;
    },
    clearPictures() {
      cleared++;
    },
    erasePicture(id) {
      erased.push(id);
    },
  };

  assert.equal(UtilityCheat.eraseAllPictures(), true);
  assert.equal(cleared, 1);
  assert.deepEqual(erased, []);

  delete globalThis.$gameScreen.clearPictures;
  assert.equal(UtilityCheat.eraseAllPictures(), true);
  assert.deepEqual(erased, [1, 2]);
});

test("getScreenEffects / clearScreenEffect：读取并清除五类效果", () => {
  let cleared = [];
  globalThis.$gameScreen = {
    _brightness: 128,
    _tone: [1, 0, 0, 0],
    _flashDuration: 10,
    _shakeDuration: 0,
    _shakePower: 0,
    _weatherType: "rain",
    _weatherPower: 1,
    clearFade() {
      cleared.push("fade");
    },
    clearTone() {
      cleared.push("tone");
    },
    clearFlash() {
      cleared.push("flash");
    },
    clearShake() {
      cleared.push("shake");
    },
    clearWeather() {
      cleared.push("weather");
    },
  };

  assert.deepEqual(UtilityCheat.getScreenEffects(), {
    fade: true,
    tone: true,
    flash: true,
    shake: false,
    weather: true,
  });

  assert.equal(UtilityCheat.clearScreenEffect("fade"), true);
  assert.equal(UtilityCheat.clearScreenEffect("unknown"), false);
  assert.deepEqual(cleared, ["fade"]);

  cleared = [];
  assert.equal(UtilityCheat.clearAllScreenEffects(), true);
  assert.deepEqual(cleared, ["fade", "tone", "flash", "shake", "weather"]);
});

test("getAudioState / stopAudio / stopAllAudio", () => {
  const stopped = [];
  globalThis.AudioManager = {
    _currentBgm: { name: "Field" },
    _currentBgs: null,
    _currentMe: { name: "Victory" },
    stopBgm() {
      stopped.push("bgm");
    },
    stopBgs() {
      stopped.push("bgs");
    },
    stopMe() {
      stopped.push("me");
    },
    stopAll() {
      stopped.push("all");
    },
  };

  assert.deepEqual(UtilityCheat.getAudioState(), {
    bgm: "Field",
    bgs: "",
    me: "Victory",
  });

  assert.equal(UtilityCheat.stopAudio("bgm"), true);
  assert.equal(UtilityCheat.stopAudio("bad"), false);
  assert.equal(UtilityCheat.stopAllAudio(), true);
  assert.deepEqual(stopped, ["bgm", "all"]);

  // 没有 stopAll 时逐个停止，并带上 SE
  delete globalThis.AudioManager.stopAll;
  globalThis.AudioManager.stopSe = () => stopped.push("se");
  assert.equal(UtilityCheat.stopAllAudio(), true);
  assert.deepEqual(stopped.slice(2), ["bgm", "bgs", "me", "se"]);
});

test("getTimerState / setTimer / stopTimer", () => {
  const calls = [];
  globalThis.$gameTimer = {
    _frames: 180,
    _working: true,
    seconds() {
      return Math.floor(this._frames / 60);
    },
    isWorking() {
      return this._working;
    },
    start(frames) {
      calls.push(["start", frames]);
      this._frames = frames;
      this._working = true;
    },
    stop() {
      calls.push(["stop"]);
      this._working = false;
    },
  };

  assert.deepEqual(UtilityCheat.getTimerState(), {
    seconds: 3,
    frames: 180,
    working: true,
  });

  assert.equal(UtilityCheat.setTimer(10, true), true);
  assert.deepEqual(calls, [["start", 600]]);
  assert.equal(globalThis.$gameTimer._frames, 600);

  assert.equal(UtilityCheat.setTimer(4, false), true);
  assert.deepEqual(calls.slice(1), [["stop"]]);
  assert.equal(globalThis.$gameTimer._frames, 240);
  assert.equal(globalThis.$gameTimer._working, false);

  // 0 秒时即使要求运行也保持停止
  assert.equal(UtilityCheat.setTimer(0, true), true);
  assert.equal(globalThis.$gameTimer._working, false);

  assert.equal(UtilityCheat.setTimer(-1, true), false);
  assert.equal(UtilityCheat.setTimer("bad", true), false);

  calls.length = 0;
  assert.equal(UtilityCheat.stopTimer(), true);
  assert.deepEqual(calls, [["stop"]]);

  globalThis.$gameTimer._frames = 120;
  globalThis.$gameTimer._working = true;
  assert.equal(UtilityCheat.clearTimer(), true);
  assert.deepEqual(calls, [["stop"], ["stop"]]);
  assert.equal(globalThis.$gameTimer._frames, 0);
  assert.equal(globalThis.$gameTimer._working, false);
});

test("引擎全局缺失时全部安全返回", () => {
  assert.deepEqual(UtilityCheat.listPictures(), []);
  assert.equal(UtilityCheat.erasePicture(1), false);
  assert.equal(UtilityCheat.eraseAllPictures(), false);
  assert.deepEqual(UtilityCheat.getScreenEffects(), {
    fade: false,
    tone: false,
    flash: false,
    shake: false,
    weather: false,
  });
  assert.equal(UtilityCheat.clearScreenEffect("fade"), false);
  assert.equal(UtilityCheat.clearAllScreenEffects(), false);
  assert.deepEqual(UtilityCheat.getAudioState(), { bgm: "", bgs: "", me: "" });
  assert.equal(UtilityCheat.stopAudio("bgm"), false);
  assert.equal(UtilityCheat.stopAllAudio(), false);
  assert.deepEqual(UtilityCheat.getTimerState(), {
    seconds: 0,
    frames: 0,
    working: false,
  });
  assert.equal(UtilityCheat.setTimer(1, true), false);
  assert.equal(UtilityCheat.stopTimer(), false);
});

test("引擎方法抛错时记录警告并返回安全值", () => {
  globalThis.$gameScreen = {
    picture() {
      throw new Error("picture boom");
    },
    erasePicture() {
      throw new Error("erase boom");
    },
    clearPictures() {
      throw new Error("clear boom");
    },
    clearFade() {
      throw new Error("fade boom");
    },
  };
  globalThis.AudioManager = {
    stopBgm() {
      throw new Error("audio boom");
    },
    stopAll() {
      throw new Error("stop all boom");
    },
  };
  globalThis.$gameTimer = {
    start() {
      throw new Error("timer boom");
    },
    stop() {
      throw new Error("stop timer boom");
    },
  };

  assert.deepEqual(UtilityCheat.listPictures(), []);
  assert.equal(UtilityCheat.erasePicture(1), false);
  assert.equal(UtilityCheat.eraseAllPictures(), false);
  assert.equal(UtilityCheat.clearScreenEffect("fade"), false);
  assert.equal(UtilityCheat.stopAudio("bgm"), false);
  assert.equal(UtilityCheat.stopAllAudio(), false);
  assert.equal(UtilityCheat.setTimer(1, true), false);
  assert.equal(UtilityCheat.stopTimer(), false);
});

test("引擎对象存在但缺少方法时安全返回", () => {
  globalThis.$gameScreen = {};
  globalThis.AudioManager = {};

  assert.deepEqual(UtilityCheat.listPictures(), []);
  assert.equal(UtilityCheat.clearScreenEffect("fade"), false);
  assert.equal(UtilityCheat.stopAudio("bgm"), false);
});

test("计时器字段缺失时用 frames / _working 回退，且可只写字段", () => {
  globalThis.$gameTimer = { _frames: 125, _working: true };

  assert.deepEqual(UtilityCheat.getTimerState(), {
    seconds: 2,
    frames: 125,
    working: true,
  });

  assert.equal(UtilityCheat.setTimer(2, false), true);
  assert.equal(globalThis.$gameTimer._frames, 120);
  assert.equal(globalThis.$gameTimer._working, false);

  assert.equal(UtilityCheat.stopTimer(), true);
  assert.equal(globalThis.$gameTimer._working, false);
});
