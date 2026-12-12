import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import MapEventPanel from "../../cheat-engine/www/cheat/panels/MapEventPanel.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";

function makePanel(overrides = {}) {
  const panel = {
    ...MapEventPanel.methods,
    actorPickerSearch: "",
    actorPickerOpen: false,
    actorProfileOpen: false,
    actorProfile: null,
    selectedMarker: null,
    ...overrides,
  };

  for (const key of [
    "selectedMarkerActorId",
    "markerCanPickActor",
    "actorPickerRows",
  ]) {
    Object.defineProperty(panel, key, {
      configurable: true,
      get() {
        return MapEventPanel.computed[key].call(panel);
      },
    });
  }

  return panel;
}

afterEach(() => {
  delete globalThis.$dataActors;
  delete globalThis.$gameParty;
  GeneralCheat.openCheatModal = () => {};
});

test("地图角色联动：队伍成员打开属性编辑器", () => {
  globalThis.$dataActors = [
    null,
    { id: 1, name: "Harold" },
    { id: 2, name: "Marsha" },
  ];
  globalThis.$gameParty = {
    members: () => [{ actorId: () => 1 }],
  };

  const panel = makePanel();
  const captured = [];
  GeneralCheat.openCheatModal = (name, props) => captured.push([name, props]);

  assert.equal(panel.isActorInParty(1), true);
  assert.equal(panel.isActorInParty(2), false);

  panel.selectedMarker = { kind: "npc", actorId: 1, name: "Harold" };
  assert.equal(panel.selectedMarkerActorId, 1);
  assert.equal(panel.markerCanPickActor, true);
  panel.openSelectedActor();

  assert.deepEqual(captured, [["stats-setting-panel", { initialActorId: 1 }]]);
});

test("地图角色联动：角色选择列表按名称 / ID 过滤", () => {
  globalThis.$dataActors = [
    null,
    { id: 1, name: "Harold" },
    { id: 2, name: "Marsha" },
    { id: 3, name: "Lucius" },
  ];
  globalThis.$gameParty = {
    members: () => [{ actorId: () => 2 }],
  };

  const panel = makePanel();
  assert.deepEqual(
    panel.actorPickerRows.map((row) => [row.id, row.name, row.inParty]),
    [
      [1, "Harold", false],
      [2, "Marsha", true],
      [3, "Lucius", false],
    ],
  );

  panel.actorPickerSearch = "mars";
  assert.deepEqual(
    panel.actorPickerRows.map((row) => row.id),
    [2],
  );

  panel.actorPickerSearch = "3";
  assert.deepEqual(
    panel.actorPickerRows.map((row) => row.id),
    [3],
  );

  panel.actorPickerSearch = "nobody";
  assert.deepEqual(panel.actorPickerRows, []);
});

test("地图角色联动：非队伍角色只读档案与无效 ID", () => {
  globalThis.$dataActors = [null, { id: 1, name: "Harold" }];
  globalThis.$gameParty = { members: () => [] };

  const panel = makePanel();
  panel.actorProfileOpen = false;
  panel.openActorById = MapEventPanel.methods.openActorById;

  // 非队伍角色没有可写的 Game_Actor：打开只读档案。
  panel.openActorById(1);
  assert.equal(panel.actorProfileOpen, true);
  assert.equal(panel.actorProfile.id, 1);

  panel.actorProfileOpen = false;
  assert.doesNotThrow(() => panel.openActorById(0));
  assert.doesNotThrow(() => panel.openActorById(Number.NaN));
  assert.equal(panel.actorProfileOpen, false);
});
