import test from "node:test";
import assert from "node:assert/strict";

import GameSystemPanel from "../../cheat-engine/www/cheat/panels/GameSystemPanel.js";
import GlobalVariablePanel from "../../cheat-engine/www/cheat/panels/GlobalVariablePanel.js";
import HealthSettingTab from "../../cheat-engine/www/cheat/panels/HealthSettingTab.js";
import ItemTableTab from "../../cheat-engine/www/cheat/panels/ItemTableTab.js";
import PartyPanel from "../../cheat-engine/www/cheat/panels/PartyPanel.js";
import StatsSettingPanel from "../../cheat-engine/www/cheat/panels/StatsSettingPanel.js";
import SwitchSettingPanel from "../../cheat-engine/www/cheat/panels/SwitchSettingPanel.js";
import VariableSettingPanel from "../../cheat-engine/www/cheat/panels/VariableSettingPanel.js";

test("SwitchSettingPanel / VariableSettingPanel：来源定位与高亮", () => {
  for (const Panel of [SwitchSettingPanel, VariableSettingPanel]) {
    const panel = {
      ...Panel.methods,
      search: "old",
      watchFilter: true,
      pagination: { page: 1, itemsPerPage: 10 },
      resolvedItemsPerPage: 10,
      filteredTableItems: [{ id: 1 }, { id: 2 }],
      highlightId: 0,
      highlightTimer: null,
      $nextTick(callback) {
        callback();
      },
    };

    Panel.methods.focusInitialId.call(panel, 2);
    assert.equal(panel.search, "");
    assert.equal(panel.watchFilter, false);
    assert.equal(panel.pagination.page, 1);
    assert.equal(panel.highlightId, 2);

    Panel.methods.focusInitialId.call(panel, 0);
    Panel.methods.focusInitialId.call(panel, 99);
    Panel.methods.clearHighlight.call(panel);
    assert.equal(panel.highlightId, 0);
    assert.equal(panel.highlightTimer, null);
  }
});

test("StatsSettingPanel / HealthSettingTab / PartyPanel：角色属性监视入口", () => {
  const calls = [];
  const stats = {
    ...StatsSettingPanel.methods,
    selectedSubTab: "equipment",
    highlightStat: "",
    isWatched: () => false,
    toggleWatch: (...args) => calls.push(["stats", ...args]),
  };

  assert.equal(StatsSettingPanel.methods.paramField.call(stats, 0), "mhp");
  assert.equal(StatsSettingPanel.methods.paramField.call(stats, 99), "");
  assert.equal(stats.isActorStatWatched(1, "hp"), false);
  StatsSettingPanel.methods.toggleActorStat.call(stats, 1, "hp");
  StatsSettingPanel.methods.toggleActorStat.call(stats, 1, "");
  StatsSettingPanel.methods.focusInitialStat.call(stats, "hp");
  assert.equal(stats.selectedSubTab, "attributes");
  assert.equal(stats.highlightStat, "hp");
  assert.deepEqual(calls[0], ["stats", "actor", 1, { field: "hp" }]);

  const health = {
    ...HealthSettingTab.methods,
    focusActorId: 1,
    focusStat: "hp",
    isWatched: () => true,
    toggleWatch: (...args) => calls.push(["health", ...args]),
  };

  assert.equal(health.isFocused({ actorId: 1 }, "hp"), true);
  assert.equal(health.isFocused({ actorId: 2 }, "hp"), false);
  assert.equal(health.isActorStatWatched(1, "hp"), true);
  HealthSettingTab.methods.toggleActorStat.call(health, 1, "hp");
  HealthSettingTab.methods.toggleActorStat.call(health, 0, "hp");
  assert.deepEqual(calls[calls.length - 1], [
    "health",
    "actor",
    1,
    { field: "hp" },
  ]);

  const party = {
    ...PartyPanel.methods,
    partyWatchFields: ["hp", "mp"],
    isWatched: () => true,
    toggleWatch: (...args) => calls.push(["party", ...args]),
  };

  assert.equal(party.isActorStatWatched(1, "hp"), true);
  assert.equal(party.rowWatched({ id: 1 }), true);
  PartyPanel.methods.togglePartyWatch.call(party, { id: 1 }, "hp");
  PartyPanel.methods.togglePartyWatch.call(party, null, "hp");
  assert.deepEqual(calls[calls.length - 1], [
    "party",
    "actor",
    1,
    { field: "hp" },
  ]);
});

test("ItemTableTab / GlobalVariablePanel / GameSystemPanel：来源定位", () => {
  const item = {
    ...ItemTableTab.methods,
    search: "old",
    onlyOwnedItems: true,
    typeFilter: "weapon",
    pagination: { page: 1, itemsPerPage: 10 },
    resolvedItemsPerPage: 10,
    filteredTableItems: [{ id: 1 }, { id: 2 }],
    highlightId: 0,
    highlightTimer: null,
    $nextTick(callback) {
      callback();
    },
  };

  ItemTableTab.methods.focusInitialItem.call(item, 2);
  assert.equal(item.search, "");
  assert.equal(item.onlyOwnedItems, false);
  assert.equal(item.highlightId, 2);
  ItemTableTab.methods.focusInitialItem.call(item, 0);
  ItemTableTab.methods.clearInitialHighlight.call(item);
  assert.equal(item.highlightId, 0);

  const calls = [];
  const globalPanel = {
    ...GlobalVariablePanel.methods,
    path: ["$gameParty"],
    isWatched: () => true,
    toggleWatch: (...args) => calls.push(["global", ...args]),
    navigateTo: (...args) => calls.push(["navigate", ...args]),
  };

  assert.deepEqual(globalPanel.globalEntryPath({ key: "_gold" }), [
    "$gameParty",
    "_gold",
  ]);
  assert.deepEqual(
    globalPanel.globalEntryPath({ key: "x", fullPath: ["a", "b"] }),
    ["a", "b"],
  );
  assert.equal(globalPanel.isGlobalWatched({ key: "_gold" }), true);
  GlobalVariablePanel.methods.toggleGlobalWatch.call(globalPanel, {
    key: "_gold",
  });
  assert.deepEqual(calls[0], [
    "global",
    "global",
    undefined,
    { path: ["$gameParty", "_gold"] },
  ]);

  GlobalVariablePanel.methods.focusInitialPath.call(globalPanel, ["a", "b"]);
  assert.deepEqual(calls[calls.length - 1], [
    "navigate",
    ["a"],
    { highlightKey: "b" },
  ]);
  GlobalVariablePanel.methods.focusInitialPath.call(globalPanel, []);

  const system = {
    ...GameSystemPanel.methods,
    isWatched: () => true,
    toggleWatch: (...args) => calls.push(["system", ...args]),
    highlightField: "",
  };

  assert.equal(system.isSystemWatched("gold"), true);
  GameSystemPanel.methods.toggleSystemWatch.call(system, "gold");
  GameSystemPanel.methods.toggleSystemWatch.call(system, "");
  GameSystemPanel.methods.focusInitialField.call(system, "gold");
  assert.equal(system.highlightField, "gold");
  assert.deepEqual(calls[calls.length - 1], [
    "system",
    "system",
    undefined,
    { field: "gold" },
  ]);
});
