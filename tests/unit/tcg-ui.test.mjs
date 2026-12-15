import test from "node:test";
import assert from "node:assert/strict";

import GameAsset, {
  containRect,
} from "../../cheat-engine/www/cheat/components/GameAsset.js";
import TcgCard from "../../cheat-engine/www/cheat/components/TcgCard.js";
import TcgCardTooltip from "../../cheat-engine/www/cheat/components/TcgCardTooltip.js";
import TcgCardLayer from "../../cheat-engine/www/cheat/components/TcgCardLayer.js";
import ActorProfileDialog from "../../cheat-engine/www/cheat/components/ActorProfileDialog.js";
import EnemyProfileDialog from "../../cheat-engine/www/cheat/components/EnemyProfileDialog.js";
import StatsSettingPanel from "../../cheat-engine/www/cheat/panels/StatsSettingPanel.js";
import PartyPanel from "../../cheat-engine/www/cheat/panels/PartyPanel.js";
import EventAnalyzerPanel from "../../cheat-engine/www/cheat/panels/EventAnalyzerPanel.js";
import {
  closeTcgCard,
  getTcgCardState,
  isTcgCardPinned,
  openTcgCard,
} from "../../cheat-engine/www/cheat/js/tcg/TcgCardController.js";
import { clearOptionalAssetCache } from "../../cheat-engine/www/cheat/js/assets/OptionalBitmap.js";

function createCanvas(width = 64, height = 64) {
  const calls = [];
  const ctx = {
    calls,
    imageSmoothingEnabled: true,
    clearRect(...args) {
      calls.push(["clearRect", ...args]);
    },
    drawImage(...args) {
      calls.push(["drawImage", ...args]);
    },
  };

  return {
    canvas: { width, height, getContext: () => ctx },
    ctx,
  };
}

function restoreGlobals(names) {
  const previous = new Map();

  for (const name of names) {
    previous.set(name, globalThis[name]);
  }

  return () => {
    for (const [name, value] of previous.entries()) {
      if (value === undefined) {
        delete globalThis[name];
      } else {
        globalThis[name] = value;
      }
    }
  };
}

test("containRect / GameAsset.draw：图标与战斗图绘制", async () => {
  assert.deepEqual(containRect(100, 50, 50), {
    dx: 0,
    dy: 12.5,
    dw: 50,
    dh: 25,
  });
  assert.deepEqual(containRect(0, 0, 20), {
    dx: 0,
    dy: 0,
    dw: 20,
    dh: 20,
  });

  const restore = restoreGlobals(["ImageManager", "window"]);
  const { canvas, ctx } = createCanvas(64, 64);
  const bitmap = {
    isReady: () => true,
    canvas: { width: 512, height: 512 },
  };

  globalThis.window = globalThis;
  globalThis.ImageManager = {
    loadSystem(name) {
      assert.equal(name, "IconSet");
      return bitmap;
    },
  };

  try {
    clearOptionalAssetCache();

    const panel = {
      kind: "item",
      recordId: 1,
      descriptor: { type: "icon", name: "IconSet", index: 17 },
      ready: false,
      $refs: { image: canvas },
    };

    await GameAsset.methods.draw.call(panel);
    assert.equal(panel.ready, true);
    assert.deepEqual(
      ctx.calls.filter(([name]) => name === "drawImage"),
      [["drawImage", bitmap.canvas, 32, 32, 32, 32, 0, 0, 64, 64]],
    );

    const battler = {
      descriptor: { type: "battler", name: "Hero" },
      ready: false,
      $refs: { image: canvas },
    };
    globalThis.ImageManager = {
      loadSvActor() {
        return { isReady: () => true, canvas: { width: 200, height: 100 } };
      },
    };
    await GameAsset.methods.draw.call(battler);
    assert.equal(battler.ready, true);
    assert.deepEqual(
      ctx.calls.filter(([name]) => name === "drawImage").at(-1),
      ["drawImage", { width: 200, height: 100 }, 0, 0, 200, 100, 0, 16, 64, 32],
    );
  } finally {
    restore();
  }
});

test("GameAsset.draw：异步加载、缺失数据与异常降级", async () => {
  const restore = restoreGlobals(["ImageManager", "window"]);
  const { canvas } = createCanvas(32, 32);
  const bitmap = {
    isReady: () => false,
    canvas: { width: 32, height: 32 },
  };

  globalThis.window = globalThis;
  globalThis.ImageManager = {
    loadFace() {
      return bitmap;
    },
  };

  try {
    clearOptionalAssetCache();

    const panel = {
      descriptor: { type: "face", name: "Actor1", index: 1 },
      ready: false,
      $refs: { image: canvas },
    };

    const pending = GameAsset.methods.draw.call(panel);
    assert.equal(panel.ready, false);

    bitmap.isReady = () => true;
    await pending;
    assert.equal(panel.ready, true);

    // 没有 canvas / descriptor / bitmap 时保持占位状态
    GameAsset.methods.draw.call({
      descriptor: null,
      ready: false,
      $refs: { image: canvas },
    });
    GameAsset.methods.draw.call({
      descriptor: { type: "icon", name: "IconSet", index: 0 },
      ready: false,
      $refs: { image: null },
    });
    clearOptionalAssetCache();
    globalThis.ImageManager = {};
    GameAsset.methods.draw.call({
      descriptor: { type: "icon", name: "IconSet", index: 0 },
      ready: false,
      $refs: { image: canvas },
    });
    clearOptionalAssetCache();
    globalThis.ImageManager = {
      loadSystem() {
        throw new Error("boom");
      },
    };
    assert.doesNotThrow(() =>
      GameAsset.methods.draw.call({
        descriptor: { type: "icon", name: "IconSet", index: 0 },
        ready: false,
        $refs: { image: canvas },
      }),
    );
  } finally {
    restore();
  }
});

test("GameAsset：computed 占位图标与 beforeUnmount", () => {
  assert.equal(
    GameAsset.computed.placeholder.call({ kind: "actor" }),
    "mdi-account",
  );
  assert.equal(
    GameAsset.computed.placeholder.call({ kind: "enemy" }),
    "mdi-skull",
  );
  assert.equal(
    GameAsset.computed.placeholder.call({ kind: "skill" }),
    "mdi-lightning-bolt",
  );
  assert.equal(
    GameAsset.computed.placeholder.call({ kind: "state" }),
    "mdi-flash",
  );
  assert.equal(
    GameAsset.computed.placeholder.call({ kind: "item" }),
    "mdi-image-outline",
  );

  const panel = { _request: {} };
  GameAsset.beforeUnmount.call(panel);
  assert.equal(panel._request, null);
});

test("TcgCard：计算属性、翻面与键盘操作", () => {
  const card = {
    kind: "item",
    id: 1,
    title: "potion",
    eyebrow: "Item",
    titleId: "x",
    accent: "vital",
    accentLabel: "Restorative",
    rarity: { key: "rare", label: "Rare", foil: true },
    stats: [{ label: "HP", value: "+10" }],
    badges: [{ label: "Cure", tone: "positive" }],
    facts: [{ label: "Price", value: "10" }],
    footer: ["Restorative"],
    sections: [],
  };

  assert.equal(TcgCard.computed.flipped.call({ side: "back" }), true);
  assert.equal(TcgCard.computed.flipped.call({ side: "front" }), false);
  assert.equal(
    TcgCard.computed.rarityClass.call({ card }),
    " tcg-card--rarity-rare",
  );
  assert.equal(TcgCard.computed.foilClass.call({ card }), " tcg-card--foil");
  assert.equal(TcgCard.computed.monogram.call({ card }), "P");
  assert.equal(TcgCard.computed.monogram.call({ card: { title: "" } }), "?");
  assert.equal(TcgCard.computed.footerFacts.call({ card }), "Restorative");
  assert.equal(TcgCard.computed.ariaLabel.call({ card }), "Item: potion");
  assert.equal(TcgCard.computed.ariaLabel.call({ card: null }), "");
  assert.deepEqual(TcgCard.computed.stats.call({ card }), card.stats);

  assert.equal(TcgCard.computed.rarityClass.call({ card: null }), "");
  assert.equal(TcgCard.computed.rarityClass.call({ card: {} }), "");
  assert.equal(TcgCard.computed.foilClass.call({ card: null }), "");
  assert.equal(TcgCard.computed.foilClass.call({ card: { rarity: null } }), "");
  assert.equal(
    TcgCard.computed.foilClass.call({ card: { rarity: { foil: false } } }),
    "",
  );
  assert.equal(TcgCard.computed.monogram.call({ card: null }), "?");
  assert.deepEqual(TcgCard.computed.stats.call({}), []);
  assert.deepEqual(TcgCard.computed.badges.call({}), []);
  assert.deepEqual(TcgCard.computed.facts.call({}), []);
  assert.equal(TcgCard.computed.footerFacts.call({}), "");
  assert.equal(
    TcgCard.computed.footerFacts.call({ card: { footer: "not-array" } }),
    "",
  );

  const emitted = [];
  const panel = {
    $emit: (name) => emitted.push(name),
    requestFlip: TcgCard.methods.requestFlip,
  };
  TcgCard.methods.requestFlip.call(panel);
  assert.deepEqual(emitted, ["flip"]);

  const event = {
    key: "Enter",
    prevented: false,
    stopped: false,
    preventDefault() {
      this.prevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
  };
  TcgCard.methods.onKeydown.call(panel, event);
  assert.equal(event.prevented, true);
  assert.deepEqual(emitted, ["flip", "flip"]);

  const escape = {
    key: "Escape",
    preventDefault() {},
    stopPropagation() {},
  };
  TcgCard.methods.onKeydown.call(panel, escape);
  assert.deepEqual(emitted, ["flip", "flip", "close"]);

  const space = {
    key: " ",
    preventDefault() {},
    stopPropagation() {},
  };
  TcgCard.methods.onKeydown.call(panel, space);
  assert.deepEqual(emitted, ["flip", "flip", "close", "flip"]);

  const other = {
    key: "a",
    preventDefault() {},
    stopPropagation() {},
  };
  TcgCard.methods.onKeydown.call(panel, other);
  assert.equal(emitted.length, 4);

  let focused = false;
  TcgCard.methods.focusCard.call({
    $refs: {
      root: {
        focus() {
          focused = true;
        },
      },
    },
  });
  assert.equal(focused, true);

  assert.doesNotThrow(() =>
    TcgCard.methods.focusCard.call({ $refs: { root: {} } }),
  );
  assert.doesNotThrow(() => TcgCard.methods.focusCard.call({ $refs: {} }));
});

test("TcgCardTooltip：悬停 / 固定打开与关闭", async () => {
  const restore = restoreGlobals(["window"]);
  globalThis.window = globalThis;

  try {
    const panel = {
      kind: "item",
      recordId: 1,
      label: "Potion",
      $el: { anchor: true },
      openTimer: null,
      cancelOpen: TcgCardTooltip.methods.cancelOpen,
      open: TcgCardTooltip.methods.open,
    };

    closeTcgCard();
    TcgCardTooltip.methods.open.call(panel, false);
    assert.equal(getTcgCardState().kind, "item");
    assert.equal(getTcgCardState().recordId, 1);
    assert.equal(getTcgCardState().label, "Potion");
    assert.equal(getTcgCardState().pinned, false);

    TcgCardTooltip.methods.openPinned.call(panel);
    assert.equal(getTcgCardState().pinned, true);
    assert.equal(getTcgCardState().focusToken, 1);

    TcgCardTooltip.methods.onPointerLeave.call(panel);
    TcgCardTooltip.methods.onBlur.call(panel);
    TcgCardTooltip.methods.scheduleOpen.call(panel);
    TcgCardTooltip.methods.cancelOpen.call(panel);

    TcgCardTooltip.methods.onFocus.call(panel, {
      relatedTarget: {
        closest: () => ({}),
      },
    });
    assert.equal(getTcgCardState().pinned, true);

    TcgCardTooltip.methods.onFocus.call(panel, { relatedTarget: null });
    assert.equal(getTcgCardState().pinned, false);

    TcgCardTooltip.methods.closeNow.call(panel);
    assert.equal(getTcgCardState().closing, true);

    await new Promise((resolve) => setTimeout(resolve, 180));
    assert.equal(getTcgCardState(), null);
  } finally {
    restore();
  }
});

test("TcgCardTooltip：data / 延迟打开回调 / 固定时不关闭", () => {
  assert.equal(TcgCardTooltip.data.call({}).openTimer, null);

  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const timers = [];
  globalThis.setTimeout = (callback) => {
    timers.push(callback);
    return timers.length;
  };
  globalThis.clearTimeout = () => {};

  try {
    const opened = [];
    const panel = {
      openTimer: null,
      open: (pinned) => opened.push(pinned),
      cancelOpen: TcgCardTooltip.methods.cancelOpen,
      scheduleOpen: TcgCardTooltip.methods.scheduleOpen,
    };

    TcgCardTooltip.methods.scheduleOpen.call(panel);
    assert.equal(timers.length, 1);
    timers[0]();
    assert.equal(panel.openTimer, null);
    assert.deepEqual(opened, [false]);

    let cancelled = 0;
    TcgCardTooltip.beforeUnmount.call({
      cancelOpen() {
        cancelled++;
      },
    });
    assert.equal(cancelled, 1);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }

  closeTcgCard();
  openTcgCard({ kind: "item", recordId: 2, label: "Pinned", pinned: true });
  const panel = {
    openTimer: null,
    cancelOpen() {},
  };
  TcgCardTooltip.methods.onPointerLeave.call(panel);
  TcgCardTooltip.methods.onBlur.call(panel);
  assert.equal(isTcgCardPinned(), true);

  openTcgCard({ kind: "item", recordId: 3, label: "Hover", pinned: false });
  TcgCardTooltip.methods.onPointerLeave.call(panel);
  TcgCardTooltip.methods.onBlur.call(panel);
  closeTcgCard();
});

test("TcgCardTooltip：aria 文案与卸载清理定时器", () => {
  const panel = { openTimer: setTimeout(() => {}, 10) };
  TcgCardTooltip.methods.cancelOpen.call(panel);
  assert.equal(panel.openTimer, null);

  assert.equal(
    TcgCardTooltip.computed.ariaLabel.call({
      label: "Potion",
      recordId: 1,
    }),
    "打开信息卡: Potion",
  );
  assert.equal(
    TcgCardTooltip.computed.ariaLabel.call({ label: "", recordId: 2 }),
    "打开信息卡: #2",
  );
});

function makeLayerCardGame() {
  return {
    $dataSystem: {
      currencyUnit: "G",
      elements: ["", "Fire"],
      terms: {
        params: ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
      },
    },
    $dataItems: [null, { id: 1, name: "Potion", itypeId: 1, effects: [] }],
    $dataStates: [null, { name: "Poison" }],
  };
}

function makeLayerPanel() {
  const panel = {
    card: null,
    side: "front",
    pinned: false,
    closing: false,
    style: { left: "0px", top: "0px" },
    _anchor: null,
    _positionTimer: null,
    $nextTick(callback) {
      if (callback) callback();
    },
    attachWindowListeners() {},
    detachWindowListeners() {},
    position() {},
    closeAndRestore: TcgCardLayer.methods.closeAndRestore,
    restoreFocus: TcgCardLayer.methods.restoreFocus,
    $el: { offsetWidth: 360, offsetHeight: 500 },
  };

  for (const [name, fn] of Object.entries(TcgCardLayer.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

test("TcgCardLayer：卡片高度 / applyState / 无效记录", async () => {
  const restore = restoreGlobals(["window"]);
  globalThis.window = { ...globalThis, ...makeLayerCardGame() };

  try {
    const panel = makeLayerPanel();

    assert.equal(TcgCardLayer.computed.cardHeight.call(panel), "500px");
    panel.card = { badges: [1, 2, 3], facts: [1, 2] };
    assert.equal(TcgCardLayer.computed.cardHeight.call(panel), "476px");
    panel.card = { badges: [1, 2, 3, 4], facts: [1, 2, 3, 4, 5] };
    assert.equal(TcgCardLayer.computed.cardHeight.call(panel), "500px");

    TcgCardLayer.methods.applyState.call(panel, null);
    assert.equal(panel.card, null);

    const state = {
      kind: "item",
      recordId: 1,
      label: "Potion",
      anchor: null,
      pinned: false,
      side: "front",
      focusToken: 0,
      closing: false,
      openedAt: 1,
    };
    TcgCardLayer.methods.applyState.call(panel, state);
    assert.equal(panel.card.title, "Potion");
    assert.equal(panel.side, "front");

    openTcgCard({ kind: "item", recordId: 999 });
    TcgCardLayer.methods.applyState.call(panel, {
      ...state,
      recordId: 999,
    });
    assert.equal(getTcgCardState().closing, true);

    await new Promise((resolve) => setTimeout(resolve, 180));
    assert.equal(getTcgCardState(), null);
  } finally {
    restore();
  }
});

test("TcgCardLayer.position / focus / closeAndRestore", () => {
  const restore = restoreGlobals(["window", "document"]);
  const listeners = [];
  globalThis.window = {
    innerWidth: 1000,
    innerHeight: 800,
    addEventListener(...args) {
      listeners.push(args);
    },
    removeEventListener() {},
  };
  globalThis.document = {
    documentElement: { clientWidth: 1000, clientHeight: 800 },
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const panel = makeLayerPanel();
    panel.card = { title: "Potion" };
    panel._anchor = {
      getBoundingClientRect: () => ({
        left: 100,
        right: 200,
        top: 100,
        bottom: 120,
        width: 100,
      }),
      contains: () => false,
    };
    panel.$el = {
      offsetWidth: 360,
      offsetHeight: 500,
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      contains: () => false,
    };

    TcgCardLayer.methods.position.call(panel);
    assert.deepEqual(panel.style, { left: "210px", top: "94px" });

    panel._anchor = null;
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    assert.deepEqual(panel.style, { left: "510px", top: "290px" });

    let focused = false;
    TcgCardLayer.methods.focusCard.call({
      $refs: {
        card: {
          focusCard() {
            focused = true;
          },
        },
      },
    });
    assert.equal(focused, true);

    let restored = false;
    globalThis.document.activeElement = {};
    panel.$el = {
      contains: () => true,
    };
    panel._anchor = {
      focus() {
        restored = true;
      },
    };
    TcgCardLayer.methods.restoreFocus.call(panel);
    assert.equal(restored, true);

    openTcgCard({ kind: "item", recordId: 1 });
    const original = getTcgCardState();
    panel.$el = { contains: () => false };
    TcgCardLayer.methods.closeAndRestore.call(panel);
    assert.equal(getTcgCardState().closing, true);
    assert.equal(original.recordId, 1);

    TcgCardLayer.methods.keepOpen.call(panel);
    TcgCardLayer.methods.onPointerLeave.call(panel);
    TcgCardLayer.methods.onFocusOut.call(panel, { relatedTarget: null });
    panel.pinned = true;
    TcgCardLayer.methods.onFocusOut.call(panel, { relatedTarget: null });
    TcgCardLayer.methods.onFocusOut.call(panel, {
      relatedTarget: { inside: true },
    });
    TcgCardLayer.methods.flipCard.call(panel);
    TcgCardLayer.methods.showSide.call(panel, "back");
    TcgCardLayer.methods.closeCard.call(panel);

    assert.ok(listeners.length >= 0);
  } finally {
    closeTcgCard();
    restore();
  }
});

test("ActorProfileDialog：百分比、标签与关闭", () => {
  const profile = {
    id: 1,
    hp: 50,
    mhp: 100,
    mp: 20,
    mmp: 40,
    tp: 10,
    maxTp: 50,
    exp: { percent: 25 },
    traits: [],
  };
  const panel = {
    profile,
    $emit: (name, value) => {
      panel.emitted = [name, value];
    },
    meterPercent: ActorProfileDialog.methods.meterPercent,
  };

  assert.equal(
    ActorProfileDialog.computed.titleId.call(panel),
    "profile-sheet-title-1",
  );
  assert.equal(ActorProfileDialog.computed.hpPercent.call(panel), 50);
  assert.equal(ActorProfileDialog.computed.mpPercent.call(panel), 50);
  assert.equal(ActorProfileDialog.computed.tpPercent.call(panel), 20);
  assert.equal(ActorProfileDialog.computed.expPercent.call(panel), 25);

  assert.equal(ActorProfileDialog.methods.meterPercent(5, 0), 0);
  assert.equal(ActorProfileDialog.methods.meterPercent("x", 10), 0);
  assert.equal(ActorProfileDialog.methods.meterPercent(200, 100), 100);
  assert.equal(ActorProfileDialog.methods.meterPercent(-5, 100), 0);

  ActorProfileDialog.methods.close.call(panel);
  assert.deepEqual(panel.emitted, ["update:modelValue", false]);

  assert.deepEqual(
    ActorProfileDialog.methods.traitIcon(
      { itemIcons: [{ kind: "state", id: 2 }] },
      0,
    ),
    { kind: "state", id: 2, icon: undefined, dot: false },
  );
  assert.deepEqual(ActorProfileDialog.methods.traitIcon({ itemIcons: [] }, 0), {
    dot: true,
    id: 0,
  });
  assert.equal(
    ActorProfileDialog.computed.titleId.call({ profile: null }),
    "profile-sheet-title-none",
  );
});

test("EnemyProfileDialog：标题与关闭", () => {
  const panel = {
    profile: { id: 3 },
    $emit: (name, value) => {
      panel.emitted = [name, value];
    },
  };

  assert.equal(
    EnemyProfileDialog.computed.titleId.call(panel),
    "enemy-profile-title-3",
  );
  assert.equal(
    EnemyProfileDialog.computed.titleId.call({ profile: null }),
    "enemy-profile-title-none",
  );
  EnemyProfileDialog.methods.close.call(panel);
  assert.deepEqual(panel.emitted, ["update:modelValue", false]);
});

test("StatsSettingPanel / PartyPanel：打开角色档案与职业名称", () => {
  const restore = restoreGlobals([
    "$gameActors",
    "$dataActors",
    "$dataClasses",
    "$dataSystem",
  ]);
  globalThis.$gameActors = { _data: [] };
  globalThis.$dataActors = [null, { id: 1, name: "Static", classId: 1 }];
  globalThis.$dataClasses = [null, { id: 1, name: "Mage", traits: [] }];
  globalThis.$dataSystem = {
    terms: { params: [] },
    equipTypes: ["", "Weapon"],
  };

  try {
    const stats = {
      actors: [{ id: 1, classId: 1 }],
      selectedTab: 1,
      classOptions: [{ title: "Mage", value: 1 }],
      profileOpen: false,
      profile: null,
    };

    StatsSettingPanel.methods.openActorProfile.call(stats);
    assert.equal(stats.profileOpen, true);
    assert.equal(stats.profile.id, 1);
    assert.equal(
      StatsSettingPanel.methods.classLabel.call(stats, { classId: 1 }),
      "Mage",
    );
    assert.equal(
      StatsSettingPanel.methods.classLabel.call(stats, { classId: 9 }),
      "#9",
    );

    const emptyStats = {
      actors: [],
      selectedTab: null,
      profileOpen: false,
      profile: null,
    };
    StatsSettingPanel.methods.openActorProfile.call(emptyStats);
    assert.equal(emptyStats.profileOpen, false);

    const party = {
      profileOpen: false,
      profile: null,
    };
    PartyPanel.methods.openActorProfile.call(party, { id: 1 });
    assert.equal(party.profileOpen, true);
    assert.equal(party.profile.id, 1);

    PartyPanel.methods.openActorProfile.call(party, null);
    assert.equal(party.profile.id, 1);
  } finally {
    restore();
  }
});

test("EventAnalyzerPanel：敌群成员与敌人档案入口", () => {
  const restore = restoreGlobals(["window", "$dataEnemies", "$dataSkills"]);
  globalThis.window = globalThis;
  globalThis.$dataEnemies = [
    null,
    { id: 1, name: "Slime", params: [], actions: [], traits: [] },
  ];
  globalThis.$dataSkills = [null, { id: 1, name: "Attack" }];

  try {
    const panel = {
      selectedKind: "battle",
      selectedEventId: 1,
      db: {
        getBattleTroop: () => ({
          members: [{ enemyId: 1 }, { enemyId: 0 }, null],
        }),
      },
    };

    const members = EventAnalyzerPanel.computed.enemyMembers.call(panel);
    assert.deepEqual(members, [{ index: 0, enemyId: 1, name: "Slime" }]);

    panel.selectedKind = "map";
    assert.deepEqual(EventAnalyzerPanel.computed.enemyMembers.call(panel), []);

    panel.selectedKind = "battle";
    panel.db = null;
    assert.deepEqual(EventAnalyzerPanel.computed.enemyMembers.call(panel), []);

    const target = {
      enemyProfileOpen: false,
      enemyProfile: null,
    };
    EventAnalyzerPanel.methods.openEnemyProfile.call(target, 1);
    assert.equal(target.enemyProfileOpen, true);
    assert.equal(target.enemyProfile.id, 1);

    EventAnalyzerPanel.methods.openEnemyProfile.call(target, 99);
    assert.equal(target.enemyProfile.id, 1);
  } finally {
    restore();
  }
});

test("TcgCardLayer：created 订阅与 beforeUnmount 清理", async () => {
  const panel = {
    applyState() {},
    detachWindowListeners() {},
    _positionTimer: null,
  };
  const originalSetTimeout = globalThis.setTimeout;

  globalThis.setTimeout = (callback) => {
    void callback;
    return 1;
  };

  try {
    TcgCardLayer.created.call(panel);
    assert.equal(typeof panel._unsubscribe, "function");
    openTcgCard({ kind: "item", recordId: 1 });
    TcgCardLayer.beforeUnmount.call(panel);
    assert.equal(panel._positionTimer, null);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    closeTcgCard();
  }

  await new Promise((resolve) => setTimeout(resolve, 180));
  assert.equal(getTcgCardState(), null);
});

test("GameAsset.draw：bitmap 字段回退 / 空 source / 空 ctx / 空矩形", async () => {
  const restore = restoreGlobals(["ImageManager", "window"]);
  const calls = [];

  globalThis.window = globalThis;

  try {
    const makeCanvas = (ctx = true) => ({
      width: 32,
      height: 32,
      getContext: () =>
        ctx
          ? {
              clearRect() {},
              drawImage(...args) {
                calls.push(args);
              },
            }
          : null,
    });

    const panel = (descriptor, bitmap, canvas) => ({
      descriptor,
      ready: false,
      $refs: { image: canvas },
    });

    globalThis.ImageManager = {
      loadSystem: () => ({
        isReady: () => true,
        _canvas: { width: 512, height: 512 },
      }),
    };
    const fallback = panel(
      { type: "icon", name: "IconSet", index: 2 },
      null,
      makeCanvas(),
    );
    clearOptionalAssetCache();
    await GameAsset.methods.draw.call(fallback);
    assert.equal(fallback.ready, true);

    globalThis.ImageManager = {
      loadSystem: () => ({ isReady: () => true }),
    };
    const noSource = panel(
      { type: "icon", name: "IconSet", index: 2 },
      null,
      makeCanvas(),
    );
    clearOptionalAssetCache();
    await GameAsset.methods.draw.call(noSource);
    assert.equal(noSource.ready, false);

    globalThis.ImageManager = {
      loadSystem: () => ({
        isReady: () => true,
        canvas: { width: 512, height: 512 },
      }),
    };
    const noCtx = panel(
      { type: "icon", name: "IconSet", index: 2 },
      null,
      makeCanvas(false),
    );
    clearOptionalAssetCache();
    await GameAsset.methods.draw.call(noCtx);
    assert.equal(noCtx.ready, false);

    const emptyRect = panel(
      { type: "battler", name: "Hero" },
      null,
      makeCanvas(),
    );
    globalThis.ImageManager = {
      loadSvActor: () => ({
        isReady: () => true,
        canvas: { width: 0, height: 0 },
      }),
    };
    clearOptionalAssetCache();
    await GameAsset.methods.draw.call(emptyRect);
    assert.equal(emptyRect.ready, true);

    const throwing = panel({ type: "icon", name: "IconSet", index: 2 }, null, {
      width: 32,
      height: 32,
      getContext: () => ({
        clearRect() {},
        drawImage() {
          throw new Error("draw failed");
        },
      }),
    });
    globalThis.ImageManager = {
      loadSystem: () => ({
        isReady: () => true,
        canvas: { width: 512, height: 512 },
      }),
    };
    clearOptionalAssetCache();
    await GameAsset.methods.draw.call(throwing);
    assert.equal(throwing.ready, false);
  } finally {
    restore();
  }
});

test("GameAsset：按可见性延迟加载 / 立即回退", () => {
  const restore = restoreGlobals(["IntersectionObserver"]);
  let drawn = 0;

  try {
    delete globalThis.IntersectionObserver;

    const immediate = {
      ...GameAsset.methods,
      visible: false,
      observer: null,
      $el: null,
      draw() {
        drawn++;
      },
    };

    GameAsset.methods.observeVisibility.call(immediate);
    assert.equal(immediate.visible, true);
    assert.equal(drawn, 1);

    const observed = [];
    globalThis.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
      }

      observe(element) {
        observed.push(element);
      }

      disconnect() {}
    };

    const lazy = {
      ...GameAsset.methods,
      $el: { id: "element" },
      visible: false,
      observer: null,
      draw() {
        drawn++;
      },
    };

    GameAsset.methods.observeVisibility.call(lazy);
    assert.equal(lazy.visible, false);
    assert.equal(observed.length, 1);

    lazy.observer.callback([{ isIntersecting: true }]);
    assert.equal(lazy.visible, true);
    assert.equal(drawn, 2);

    GameAsset.methods.reveal.call(lazy);
    assert.equal(drawn, 2);
  } finally {
    restore();
  }
});

test("GameAsset：computed descriptor / watch / mounted", () => {
  const restore = restoreGlobals([
    "window",
    "$dataItems",
    "$dataActors",
    "$gameActors",
  ]);
  globalThis.window = globalThis;
  globalThis.$dataItems = [null, { id: 1, iconIndex: 3 }];
  globalThis.$dataActors = [null, { id: 1, faceName: "Face", faceIndex: 0 }];
  globalThis.$gameActors = { _data: [] };

  try {
    const descriptor = GameAsset.computed.descriptor.call({
      kind: "item",
      recordId: 1,
    });
    assert.deepEqual(descriptor, {
      type: "icon",
      name: "IconSet",
      index: 3,
    });

    let drawn = 0;
    GameAsset.watch.descriptor.handler.call({
      visible: true,
      draw() {
        drawn++;
      },
    });
    GameAsset.watch.size.call({
      visible: true,
      draw() {
        drawn++;
      },
    });
    assert.equal(drawn, 2);

    // 还没滚到可见区域时不加载图片。
    let hiddenDrawn = 0;
    GameAsset.watch.descriptor.handler.call({
      visible: false,
      draw() {
        hiddenDrawn++;
      },
    });
    GameAsset.watch.size.call({
      visible: false,
      draw() {
        hiddenDrawn++;
      },
    });
    assert.equal(hiddenDrawn, 0);

    let observed = 0;
    GameAsset.mounted.call({
      observeVisibility() {
        observed++;
      },
    });
    assert.equal(observed, 1);

    assert.deepEqual(GameAsset.data.call({}), {
      ready: false,
      visible: false,
      observer: null,
    });
  } finally {
    restore();
  }
});

test("TcgCardLayer：窗口监听器的按键 / 指针 / 视口分支", () => {
  const restore = restoreGlobals(["window", "document"]);
  const registered = new Map();
  const removed = [];
  globalThis.window = {
    innerWidth: 1000,
    innerHeight: 800,
    addEventListener(type, handler, capture) {
      registered.set(`${type}:${capture}`, handler);
    },
    removeEventListener(type, capture) {
      removed.push(`${type}:${capture}`);
    },
  };
  globalThis.document = {
    documentElement: { clientWidth: 1000, clientHeight: 800 },
    activeElement: null,
    addEventListener(type, handler, capture) {
      registered.set(`doc:${type}:${capture}`, handler);
    },
    removeEventListener(type, capture) {
      removed.push(`doc:${type}:${capture}`);
    },
  };

  try {
    const panel = {
      _listening: false,
      card: { title: "Potion" },
      _anchor: null,
      $el: { contains: () => false },
      _onViewport: null,
      _onKeyDown: null,
      _onPointerDown: null,
      positionCalls: 0,
      closeCalls: 0,
      position() {
        this.positionCalls++;
      },
      closeAndRestore() {
        this.closeCalls++;
      },
    };

    TcgCardLayer.methods.attachWindowListeners.call(panel);
    TcgCardLayer.methods.attachWindowListeners.call(panel);
    assert.equal(panel._listening, true);
    assert.ok(registered.has("keydown:true"));
    assert.ok(registered.has("doc:pointerdown:true"));

    panel._onViewport();
    assert.equal(panel.positionCalls, 1);

    panel._onKeyDown({ key: "a" });
    assert.equal(panel.closeCalls, 0);
    panel._onKeyDown({
      key: "Escape",
      stopPropagation() {},
      preventDefault() {},
    });
    assert.equal(panel.closeCalls, 1);

    panel._onPointerDown({ target: {} });
    assert.equal(panel.closeCalls, 2);

    panel.$el = { contains: () => true };
    panel._onPointerDown({ target: {} });
    assert.equal(panel.closeCalls, 2);

    panel.$el = { contains: () => false };
    panel._anchor = { contains: () => true };
    panel._onPointerDown({ target: {} });
    assert.equal(panel.closeCalls, 2);

    panel.$el = null;
    panel._onPointerDown({ target: {} });
    assert.equal(panel.closeCalls, 2);

    TcgCardLayer.methods.detachWindowListeners.call(panel);
    assert.equal(panel._listening, false);
    TcgCardLayer.methods.detachWindowListeners.call(panel);
    assert.ok(removed.length >= 4);
  } finally {
    restore();
  }
});

test("TcgCardLayer：applyState 关注分支与 beforeUnmount 定时器", async () => {
  const restore = restoreGlobals(["window"]);
  globalThis.window = { ...globalThis, ...makeLayerCardGame() };

  try {
    let focused = 0;
    const panel = makeLayerPanel();
    panel._openedAt = 1;
    panel._focusBaseline = 0;
    panel._positionTimer = setTimeout(() => {}, 1000);
    panel.focusCard = () => focused++;
    panel.applyState = TcgCardLayer.methods.applyState;

    TcgCardLayer.methods.applyState.call(panel, {
      kind: "item",
      recordId: 1,
      label: "",
      anchor: null,
      pinned: true,
      side: "front",
      focusToken: 1,
      closing: false,
      openedAt: 1,
    });

    assert.equal(focused, 1);
    assert.ok(panel.card);
    clearTimeout(panel._positionTimer);

    let detached = 0;
    const panel2 = makeLayerPanel();
    panel2._unsubscribe = () => {};
    panel2._positionTimer = setTimeout(() => {}, 1000);
    panel2.detachWindowListeners = () => detached++;

    TcgCardLayer.beforeUnmount.call(panel2);
    assert.equal(detached, 1);
    assert.equal(panel2._positionTimer, null);
  } finally {
    restore();
  }
});

test("TcgCardLayer.position：左右分支 / 顶部夹取 / 空锚点", () => {
  const restore = restoreGlobals(["window", "document"]);
  globalThis.window = {
    innerWidth: 1000,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = {
    documentElement: { clientWidth: 1000, clientHeight: 800 },
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const panel = makeLayerPanel();
    panel.card = { title: "Potion" };
    panel.$el = {
      offsetWidth: 360,
      offsetHeight: 500,
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      contains: () => false,
    };

    // 右侧放不下，改为锚点左侧
    panel._anchor = {
      getBoundingClientRect: () => ({
        left: 850,
        right: 900,
        top: 100,
        bottom: 120,
        width: 50,
      }),
    };
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    assert.equal(panel.style.left, "480px");

    // 上方超出视口，夹到 padding
    panel._anchor = {
      getBoundingClientRect: () => ({
        left: 100,
        right: 200,
        top: 0,
        bottom: 20,
        width: 100,
      }),
    };
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    assert.equal(panel.style.top, "10px");

    // 下方超出视口，改为贴底
    panel._anchor = {
      getBoundingClientRect: () => ({
        left: 100,
        right: 200,
        top: 700,
        bottom: 720,
        width: 100,
      }),
    };
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    assert.equal(panel.style.top, "290px");

    // 0 尺寸锚点回退到视口中心
    panel._anchor = {
      getBoundingClientRect: () => ({
        left: 100,
        right: 100,
        top: 100,
        bottom: 100,
        width: 0,
        height: 0,
      }),
    };
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    assert.equal(panel.style.left, "510px");

    // 卡片比剩余空间宽时走居中兜底并夹到左侧 padding
    panel._anchor = null;
    panel.$el.offsetWidth = 1200;
    panel.style = { left: "0px", top: "0px" };
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    assert.equal(panel.style.left, "10px");

    panel.card = null;
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
    panel.card = { title: "Potion" };
    panel.$el = null;
    panel.style = { left: "0px", top: "0px" };
    TcgCardLayer.methods.position.call(panel);
  } finally {
    restore();
  }
});

test("TcgCardLayer：恢复焦点 / 离开 / 翻面 / watch", async () => {
  const restore = restoreGlobals(["document"]);
  globalThis.document = {
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const panel = {
      _anchor: null,
      $el: { contains: () => false },
      pinned: false,
      $nextTick(callback) {
        if (callback) callback();
      },
      positionCalls: 0,
      position() {
        this.positionCalls++;
      },
    };

    TcgCardLayer.methods.restoreFocus.call(panel);

    panel._anchor = { focus: undefined };
    TcgCardLayer.methods.restoreFocus.call(panel);

    panel._anchor = {
      focus() {
        throw new Error("focus failed");
      },
    };
    globalThis.document.activeElement = {};
    panel.$el = { contains: () => true };
    assert.doesNotThrow(() => TcgCardLayer.methods.restoreFocus.call(panel));

    panel._anchor = { focus() {} };
    globalThis.document.activeElement = {};
    panel.$el = { contains: () => false };
    TcgCardLayer.methods.restoreFocus.call(panel);

    panel.pinned = true;
    TcgCardLayer.methods.onPointerLeave.call(panel);
    panel.pinned = false;
    TcgCardLayer.methods.onPointerLeave.call(panel);

    panel.pinned = false;
    TcgCardLayer.methods.onFocusOut.call(panel, { relatedTarget: null });

    panel.pinned = true;
    panel.$el = { contains: () => true };
    TcgCardLayer.methods.onFocusOut.call(panel, {
      relatedTarget: { inside: true },
    });
    panel.$el = { contains: () => false };
    TcgCardLayer.methods.onFocusOut.call(panel, { relatedTarget: null });

    TcgCardLayer.methods.flipCard.call(panel);
    assert.equal(panel.positionCalls, 1);
    TcgCardLayer.methods.showSide.call(panel, "back");
    assert.equal(panel.positionCalls, 2);
    TcgCardLayer.watch.side.call(panel);
    assert.equal(panel.positionCalls, 3);

    await new Promise((resolve) => setTimeout(resolve, 200));
  } finally {
    restore();
  }
});

test("TcgCard：缺少 badges / facts / footer 时返回空值", () => {
  assert.deepEqual(TcgCard.computed.badges.call({ card: {} }), []);
  assert.deepEqual(TcgCard.computed.facts.call({ card: {} }), []);
  assert.equal(TcgCard.computed.footerFacts.call({ card: {} }), "");
});

test("TcgCardLayer：data / ariaLabel / applyState 清理定时器 / 关闭时恢复焦点", () => {
  assert.deepEqual(TcgCardLayer.data.call({}), {
    card: null,
    side: "front",
    pinned: false,
    closing: false,
    style: { left: "0px", top: "0px" },
  });
  assert.equal(
    TcgCardLayer.computed.ariaLabel.call({ card: null }),
    "打开信息卡: ",
  );
  assert.equal(
    TcgCardLayer.computed.ariaLabel.call({ card: { title: "Potion" } }),
    "打开信息卡: Potion",
  );

  const panel = {
    card: { title: "Potion" },
    _positionTimer: setTimeout(() => {}, 1000),
    _anchor: { id: 1 },
    detachWindowListeners() {},
  };
  TcgCardLayer.methods.applyState.call(panel, null);
  assert.equal(panel.card, null);
  assert.equal(panel._anchor, null);
  assert.equal(panel._positionTimer, null);

  let restored = 0;
  const restoreDocument = restoreGlobals(["document"]);
  globalThis.document = {
    activeElement: {},
    addEventListener() {},
    removeEventListener() {},
  };
  try {
    const closePanel = {
      $el: { contains: () => true },
      restoreFocus() {
        restored++;
      },
    };
    TcgCardLayer.methods.closeAndRestore.call(closePanel);
    assert.equal(restored, 1);
  } finally {
    restoreDocument();
  }
});

test("GameAsset：没有 IntersectionObserver 时立即显示并绘制，watch 只在可见时重绘", () => {
  const restore = restoreGlobals(["IntersectionObserver"]);
  delete globalThis.IntersectionObserver;

  try {
    const calls = [];
    const makeInstance = (overrides = {}) => ({
      ...GameAsset.methods,
      ready: false,
      visible: false,
      observer: null,
      _request: null,
      $el: {},
      $refs: {},
      descriptor: null,
      draw() {
        calls.push("draw");
      },
      ...overrides,
    });

    const instance = makeInstance();
    GameAsset.methods.observeVisibility.call(instance);
    assert.equal(instance.visible, true);
    assert.equal(instance.observer, null);
    assert.deepEqual(calls, ["draw"]);

    // 已显示后再次 reveal 不重复绘制
    GameAsset.methods.reveal.call(instance);
    assert.deepEqual(calls, ["draw"]);

    // 没有 $el 时直接 reveal
    const noElement = makeInstance({ $el: null });
    GameAsset.methods.observeVisibility.call(noElement);
    assert.equal(noElement.visible, true);
    assert.equal(calls.filter((name) => name === "draw").length, 2);

    // mounted 有/没有 observeVisibility 方法都能工作
    GameAsset.mounted.call({
      observeVisibility() {
        calls.push("observe");
      },
    });
    GameAsset.mounted.call({
      draw() {
        calls.push("mounted-draw");
      },
    });
    GameAsset.mounted.call({
      ...GameAsset.methods,
      visible: false,
      observer: null,
      $el: {},

      draw() {
        calls.push("mounted-observe-draw");
      },
    });
    assert.ok(calls.includes("observe"));
    assert.ok(calls.includes("mounted-draw"));
    assert.ok(calls.includes("mounted-observe-draw"));

    // watch 只在可见时重绘
    calls.length = 0;
    GameAsset.watch.descriptor.handler.call({
      visible: true,
      draw: () => calls.push("d"),
    });
    GameAsset.watch.descriptor.handler.call({
      visible: false,
      draw: () => calls.push("no"),
    });
    GameAsset.watch.size.call({ visible: true, draw: () => calls.push("s") });
    GameAsset.watch.size.call({ visible: false, draw: () => calls.push("no") });
    assert.deepEqual(calls, ["d", "s"]);

    // beforeUnmount 有/没有 disconnectObserver 都能卸载
    const unmount = {
      _request: {},
      disconnectObserver: () => calls.push("disconnect"),
    };
    GameAsset.beforeUnmount.call(unmount);
    assert.equal(unmount._request, null);
    assert.deepEqual(calls, ["d", "s", "disconnect"]);
    assert.doesNotThrow(() => GameAsset.beforeUnmount.call({ _request: {} }));
  } finally {
    restore();
  }
});

test("GameAsset：共享 IntersectionObserver 复用、回调、异常与降级", () => {
  const restore = restoreGlobals(["IntersectionObserver"]);

  try {
    const instances = [];

    class FakeIntersectionObserver {
      constructor(callback, options) {
        this.callback = callback;
        this.options = options;
        this.observed = [];
        this.unobserved = [];
        this.disconnected = 0;
        instances.push(this);
      }

      observe(element) {
        if (element && element.throwOnObserve) {
          throw new Error("observe failed");
        }
        this.observed.push(element);
      }

      unobserve(element) {
        this.unobserved.push(element);
      }
    }

    globalThis.IntersectionObserver = FakeIntersectionObserver;

    const calls = [];
    const makeInstance = (element) => ({
      ...GameAsset.methods,
      ready: false,
      visible: false,
      observer: null,
      _request: null,
      $el: element,
      draw() {
        calls.push("draw");
      },
    });

    const element1 = { id: 1 };
    const element2 = { id: 2 };
    const first = makeInstance(element1);
    const second = makeInstance(element2);

    GameAsset.methods.observeVisibility.call(first);
    GameAsset.methods.observeVisibility.call(second);
    assert.equal(instances.length, 1, "多个实例共享同一个 observer");
    assert.deepEqual(instances[0].observed, [element1, element2]);
    assert.equal(instances[0].options.rootMargin, "200px 0px");

    // 直接调用实例上兼容的 observer.callback：只有相交项触发 reveal
    first.observer.callback([{ isIntersecting: false }]);
    assert.equal(first.visible, false);
    first.observer.callback([null, { isIntersecting: true }]);
    assert.equal(first.visible, true);
    assert.deepEqual(calls, ["draw"]);
    assert.deepEqual(instances[0].unobserved, [element1]);

    // 共享 observer 的 entries 回调会通知对应元素
    instances[0].callback([
      { isIntersecting: false, target: element2 },
      { isIntersecting: true, target: element2 },
      { isIntersecting: true, target: { id: "missing" } },
    ]);
    assert.equal(second.visible, true);
    assert.ok(calls.includes("draw"));

    // observe 抛错时回退为立即 reveal
    const failing = makeInstance({ throwOnObserve: true });
    GameAsset.methods.observeVisibility.call(failing);
    assert.equal(failing.visible, true);
    assert.equal(failing.observer, null);
    assert.equal(failing.__observerElement, null);

    // 没有 unobserve 时退回 disconnect
    let disconnectObserver = null;
    class DisconnectOnlyObserver {
      constructor(callback) {
        this.callback = callback;
        this.disconnectCount = 0;
        disconnectObserver = this;
      }

      observe() {}

      disconnect() {
        this.disconnectCount += 1;
      }
    }
    globalThis.IntersectionObserver = DisconnectOnlyObserver;
    const disconnectInstance = makeInstance({});
    GameAsset.methods.observeVisibility.call(disconnectInstance);
    assert.equal(disconnectObserver.disconnectCount, 0);
    GameAsset.methods.reveal.call(disconnectInstance);
    assert.equal(disconnectObserver.disconnectCount, 1);

    // unobserve 抛错被吞掉
    class ThrowingUnobserveObserver {
      constructor(callback) {
        this.callback = callback;
      }

      observe() {}

      unobserve() {
        throw new Error("unobserve failed");
      }
    }
    globalThis.IntersectionObserver = ThrowingUnobserveObserver;
    const throwingInstance = makeInstance({});
    GameAsset.methods.observeVisibility.call(throwingInstance);
    assert.doesNotThrow(() => GameAsset.methods.reveal.call(throwingInstance));

    // 构造函数抛错时回退为立即显示
    globalThis.IntersectionObserver = class {
      constructor() {
        throw new Error("unsupported");
      }
    };
    const fallback = makeInstance({});
    GameAsset.methods.observeVisibility.call(fallback);
    assert.equal(fallback.visible, true);
    assert.equal(fallback.observer, null);
  } finally {
    restore();
  }
});

test("GameAsset.draw：位图 / 上下文 / 绘制异常与加载拒绝降级为占位", async () => {
  const restore = restoreGlobals(["ImageManager", "window"]);
  const { canvas, ctx } = createCanvas(64, 64);

  try {
    globalThis.window = globalThis;

    // 位图缺少 canvas 字段
    clearOptionalAssetCache();
    globalThis.ImageManager = {
      loadSystem: () => ({ isReady: () => true }),
    };
    const noSource = {
      descriptor: { type: "icon", name: "IconSet", index: 0 },
      ready: false,
      $refs: { image: canvas },
    };
    await GameAsset.methods.draw.call(noSource);
    assert.equal(noSource.ready, false);

    // 画布上下文不可用
    clearOptionalAssetCache();
    globalThis.ImageManager = {
      loadSystem: () => ({
        isReady: () => true,
        canvas: { width: 32, height: 32 },
      }),
    };
    const noContext = {
      descriptor: { type: "icon", name: "IconSet", index: 0 },
      ready: false,
      $refs: { image: { width: 64, height: 64, getContext: () => null } },
    };
    await GameAsset.methods.draw.call(noContext);
    assert.equal(noContext.ready, false);

    // drawImage 抛错
    clearOptionalAssetCache();
    const throwingCanvas = {
      width: 64,
      height: 64,
      getContext: () => ({
        clearRect() {},
        drawImage() {
          throw new Error("draw failed");
        },
      }),
    };
    const throwingPanel = {
      descriptor: { type: "icon", name: "IconSet", index: 0 },
      ready: false,
      $refs: { image: throwingCanvas },
    };
    await GameAsset.methods.draw.call(throwingPanel);
    assert.equal(throwingPanel.ready, false);

    // 可选素材加载 Promise 被拒绝（location getter 抛错）
    clearOptionalAssetCache();
    globalThis.window = {
      get location() {
        throw new Error("location broken");
      },
    };
    const rejected = {
      descriptor: { type: "face", name: "Hero" },
      ready: false,
      $refs: { image: canvas },
    };
    await assert.doesNotReject(() => GameAsset.methods.draw.call(rejected));
    assert.equal(rejected.ready, false);

    // 正常绘制路径仍然可用（含 imageSmoothingEnabled）
    globalThis.window = globalThis;
    clearOptionalAssetCache();
    globalThis.ImageManager = {
      loadSystem: () => ({
        isReady: () => true,
        canvas: { width: 32, height: 32 },
      }),
    };
    const ok = {
      descriptor: { type: "icon", name: "IconSet", index: 0 },
      ready: false,
      $refs: { image: canvas },
    };
    await GameAsset.methods.draw.call(ok);
    assert.equal(ok.ready, true);
    assert.equal(ctx.imageSmoothingEnabled, false);
  } finally {
    restore();
    clearOptionalAssetCache();
  }
});
