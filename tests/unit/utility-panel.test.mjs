import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import UtilityPanel from "../../cheat-engine/www/cheat/panels/UtilityPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";

const GLOBALS = [
  "$gamePlayer",
  "$gameParty",
  "$gameMap",
  "$gameSystem",
  "$gameScreen",
  "$gameTimer",
  "AudioManager",
];

function makePanel(overrides = {}) {
  const panel = {
    ...UtilityPanel.methods,
    ...UtilityPanel.data.call({}),
    ...overrides,
  };

  for (const [name, fn] of Object.entries(UtilityPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

function installGame(overrides = {}) {
  globalThis.$gamePlayer = { x: 0, y: 0 };
  globalThis.$gameParty = { members: () => [] };
  globalThis.$gameMap = {};
  globalThis.$gameSystem = {};
  globalThis.$gameScreen = {
    _brightness: 255,
    _tone: [0, 0, 0, 0],
    _flashDuration: 0,
    _flashColor: [0, 0, 0, 0],
    _shakeDuration: 0,
    _shakePower: 0,
    _weatherType: "none",
    _weatherPower: 0,
    pictures: {
      1: { _name: "Cloud", _x: 2, _y: 3, _origin: 1, _opacity: 128 },
    },
    picture(id) {
      return this.pictures[id] || null;
    },
    erasePicture(id) {
      delete this.pictures[id];
    },
    clearPictures() {
      this.pictures = {};
    },
    clearFade() {
      this._brightness = 255;
    },
    clearTone() {
      this._tone = [0, 0, 0, 0];
    },
    clearFlash() {
      this._flashDuration = 0;
    },
    clearShake() {
      this._shakeDuration = 0;
      this._shakePower = 0;
    },
    clearWeather() {
      this._weatherType = "none";
      this._weatherPower = 0;
    },
  };
  globalThis.$gameTimer = {
    _frames: 120,
    _working: true,
    seconds() {
      return Math.floor(this._frames / 60);
    },
    isWorking() {
      return this._working;
    },
    start(frames) {
      this._frames = frames;
      this._working = true;
    },
    stop() {
      this._working = false;
    },
  };
  globalThis.AudioManager = {
    _currentBgm: { name: "Theme" },
    _currentBgs: { name: "" },
    _currentMe: null,
    stopBgm() {
      this._currentBgm = { name: "" };
    },
    stopBgs() {
      this._currentBgs = { name: "" };
    },
    stopMe() {
      this._currentMe = { name: "" };
    },
    stopAll() {
      this._currentBgm = { name: "" };
      this._currentBgs = { name: "" };
      this._currentMe = { name: "" };
    },
  };

  for (const [name, value] of Object.entries(overrides)) {
    globalThis[name] = value;
  }
}

function captureAlerts(t) {
  const alerts = [];

  t.after(() => {
    Alert.handler = null;
    Alert.pending = [];
  });
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));

  return alerts;
}

beforeEach(() => {
  for (const name of GLOBALS) {
    delete globalThis[name];
  }
});

afterEach(() => {
  for (const name of GLOBALS) {
    delete globalThis[name];
  }
});

test("UtilityPanel：created / initializeVariables 读取图片、效果、音频与计时器", () => {
  installGame();
  const panel = makePanel();

  UtilityPanel.created.call(panel);

  assert.deepEqual(panel.pictures, [
    { id: 1, name: "Cloud", x: 2, y: 3, origin: 1, opacity: 128 },
  ]);
  assert.deepEqual(panel.effects, {
    fade: false,
    tone: false,
    flash: false,
    shake: false,
    weather: false,
  });
  assert.deepEqual(panel.audio, { bgm: "Theme", bgs: "", me: "" });
  assert.deepEqual(panel.timer, { seconds: 2, frames: 120, working: true });
  assert.equal(panel.timerInput, 2);
  assert.equal(panel.timerRunning, false);
});

test("UtilityPanel.computed：效果与音频行按固定顺序生成", () => {
  installGame();
  const panel = makePanel();

  panel.effects.fade = true;
  panel.effects.weather = true;
  panel.audio.bgm = "Theme";

  assert.deepEqual(
    panel.effectRows.map((row) => [row.kind, row.labelKey, row.active]),
    [
      ["fade", "utility.effectFade", true],
      ["tone", "utility.effectTone", false],
      ["flash", "utility.effectFlash", false],
      ["shake", "utility.effectShake", false],
      ["weather", "utility.effectWeather", true],
    ],
  );
  assert.deepEqual(
    panel.audioRows.map((row) => [row.kind, row.labelKey, row.name]),
    [
      ["bgm", "utility.bgm", "Theme"],
      ["bgs", "utility.bgs", ""],
      ["me", "utility.me", ""],
    ],
  );
});

test("UtilityPanel：图片删除成功会刷新，失败保持原样", (t) => {
  installGame();
  captureAlerts(t);
  const panel = makePanel();

  UtilityPanel.created.call(panel);
  panel.erasePicture(1);

  assert.deepEqual(panel.pictures, []);

  // 未就绪时不执行删除。
  delete globalThis.$gameSystem;
  panel.pictures = [{ id: 9, name: "Kept" }];
  panel.erasePicture(9);
  assert.deepEqual(panel.pictures, [{ id: 9, name: "Kept" }]);

  installGame();
  panel.pictures = [{ id: 9, name: "Kept" }];
  panel.erasePicture(0);
  assert.deepEqual(
    panel.pictures,
    [{ id: 9, name: "Kept" }],
    "无效 ID 删除失败后不刷新列表",
  );
});

test("UtilityPanel：批量删除图片与清理屏幕效果", (t) => {
  installGame();
  const alerts = captureAlerts(t);
  const panel = makePanel();

  panel.effects = {
    fade: true,
    tone: true,
    flash: true,
    shake: true,
    weather: true,
  };
  panel.eraseAllPictures();
  assert.equal(alerts.at(-1).level, "success");
  assert.deepEqual(panel.pictures, []);

  globalThis.$gameScreen._brightness = 100;
  globalThis.$gameScreen._tone = [1, 2, 3, 4];
  globalThis.$gameScreen._flashDuration = 10;
  globalThis.$gameScreen._shakePower = 2;
  globalThis.$gameScreen._weatherType = "rain";
  globalThis.$gameScreen._weatherPower = 3;

  panel.clearEffect("fade");
  assert.equal(panel.effects.fade, false);

  panel.clearAllEffects();
  assert.deepEqual(panel.effects, {
    fade: false,
    tone: false,
    flash: false,
    shake: false,
    weather: false,
  });

  // 未知效果不会刷新。
  panel.effects.fade = true;
  panel.clearEffect("unknown");
  assert.equal(panel.effects.fade, true);
});

test("UtilityPanel：停止单个 / 全部音频", (t) => {
  installGame();
  const alerts = captureAlerts(t);
  const panel = makePanel();

  panel.stopAudio("bgm");
  assert.equal(panel.audio.bgm, "");

  panel.stopAllAudio();
  assert.equal(alerts.at(-1).level, "success");
  assert.deepEqual(panel.audio, { bgm: "", bgs: "", me: "" });

  // 未知通道不刷新。
  panel.audio.bgm = "Theme";
  panel.stopAudio("unknown");
  assert.equal(panel.audio.bgm, "Theme");
});

test("UtilityPanel：应用 / 停止计时器", (t) => {
  installGame();
  captureAlerts(t);
  const panel = makePanel();

  panel.timerInput = 30;
  panel.timerRunning = true;
  panel.applyTimer();

  assert.deepEqual(panel.timer, { seconds: 30, frames: 1800, working: true });
  assert.equal(panel.timerInput, 30);
  assert.equal(panel.timerRunning, true);

  panel.stopTimer();
  assert.equal(panel.timer.working, false);

  // 未就绪时直接返回，不修改计时器。
  delete globalThis.$gameMap;
  panel.timerInput = 5;
  panel.applyTimer();
  assert.equal(globalThis.$gameTimer._frames, 1800);

  panel.stopTimer();
  assert.equal(globalThis.$gameTimer._working, false);
});

test("UtilityPanel：关闭计时器会清空剩余时间", (t) => {
  installGame();
  captureAlerts(t);
  const panel = makePanel();

  panel.timerInput = 12;
  panel.timerRunning = true;
  panel.applyTimer();
  assert.equal(globalThis.$gameTimer._frames, 720);

  panel.clearTimer();
  assert.equal(globalThis.$gameTimer._frames, 0);
  assert.equal(panel.timer.seconds, 0);
  assert.equal(panel.timer.working, false);
});
