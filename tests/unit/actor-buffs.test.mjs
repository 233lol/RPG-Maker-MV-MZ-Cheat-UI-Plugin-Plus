import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import StatsSettingPanel from "../../cheat-engine/www/cheat/panels/StatsSettingPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import {
  buffRateForLevel,
  clampBuffLevel,
  clampBuffTurns,
  clearActorBuffs,
  readActorBuffs,
  setActorBuff,
} from "../../cheat-engine/www/cheat/js/actor/buffs.js";

afterEach(() => {
  delete globalThis.$gamePlayer;
  delete globalThis.$gameParty;
  Alert.handler = null;
  Alert.pending = [];
});

function makeActor(overrides = {}) {
  const actor = {
    _buffs: [0, 0, 0, 0, 0, 0, 0, 0],
    _buffTurns: [0, 0, 0, 0, 0, 0, 0, 0],
    refreshed: 0,
    paramBuffRate(id) {
      return [0.5, 0.75, 1, 1.25, 1.5][this._buffs[id] + 2];
    },
    refresh() {
      this.refreshed++;
    },
    ...overrides,
  };
  return actor;
}

test("buff helper：等级 / 回合与默认倍率收敛", () => {
  assert.equal(clampBuffLevel(-9), -2);
  assert.equal(clampBuffLevel(9), 2);
  assert.equal(clampBuffLevel("bad"), 0);
  assert.equal(clampBuffLevel(1.9), 1);
  assert.equal(clampBuffTurns(0), 1);
  assert.equal(clampBuffTurns(-5), 1);
  assert.equal(clampBuffTurns(2000), 999);
  assert.equal(clampBuffTurns(3.8), 3);
  assert.equal(clampBuffTurns("bad"), 1);
  assert.equal(buffRateForLevel(-2), 0.5);
  assert.equal(buffRateForLevel(2), 1.5);
  assert.equal(buffRateForLevel(99), 1.5);
});

test("readActorBuffs：读取等级 / 回合 / 倍率并安全回退", () => {
  const actor = makeActor();
  actor._buffs[2] = 2;
  actor._buffTurns[2] = 3;
  actor._buffs[3] = -1;
  actor._buffTurns[3] = 0;

  const rows = readActorBuffs(actor, [
    "Max HP",
    "Max MP",
    "Attack",
    "Defense",
    "M.Attack",
    "M.Defense",
    "Agility",
    "Luck",
  ]);

  assert.equal(rows.length, 8);
  assert.deepEqual(rows[2], {
    id: 2,
    field: "atk",
    name: "Attack",
    level: 2,
    turns: 3,
    rate: 1.5,
  });
  assert.equal(rows[3].level, -1);
  assert.equal(rows[3].turns, 1, "零回合的增减益至少保留 1 回合");
  assert.equal(rows[3].rate, 0.75);
  assert.equal(rows[0].turns, 0, "没有增减益时回合为 0");

  assert.deepEqual(readActorBuffs(null), []);
  assert.deepEqual(readActorBuffs("bad"), []);

  const fallback = readActorBuffs(
    makeActor({
      _buffs: undefined,
      _buffTurns: undefined,
      paramBuffRate() {
        throw new Error("not ready");
      },
    }),
  );
  assert.equal(fallback.length, 8);
  assert.equal(fallback[0].name, "mhp");
  assert.equal(fallback[0].rate, 1);

  const extended = readActorBuffs(
    makeActor({
      _buffs: [0, 0, 0, 0, 0, 0, 0, 0, 1],
      paramBuffRate: () => 0,
    }),
  );
  assert.equal(extended.length, 9);
  assert.equal(extended[8].field, "param8");
  assert.equal(extended[8].name, "Param 9");
  assert.equal(extended[8].rate, 1.25);
});

test("setActorBuff / clearActorBuffs：写入、边界与刷新", () => {
  assert.equal(setActorBuff(null, 0, 1), false);
  assert.equal(setActorBuff({}, -1, 1), false);
  assert.equal(setActorBuff({}, 8, 1), false);
  assert.equal(setActorBuff({}, "bad", 1), false);

  const actor = makeActor({
    _buffs: undefined,
    _buffTurns: undefined,
  });
  assert.equal(setActorBuff(actor, 1, 2, 5), true);
  assert.equal(actor._buffs[1], 2);
  assert.equal(actor._buffTurns[1], 5);
  assert.equal(actor.refreshed, 1);

  assert.equal(setActorBuff(actor, 1, 0, 999), true);
  assert.equal(actor._buffs[1], 0);
  assert.equal(actor._buffTurns[1], 0);

  assert.equal(setActorBuff(actor, 2, 1), true);
  assert.equal(actor._buffTurns[2], 1);

  actor._buffTurns[3] = 7;
  assert.equal(setActorBuff(actor, 3, -2), true);
  assert.equal(actor._buffTurns[3], 7, "修改等级时保留已有回合");

  assert.equal(setActorBuff(actor, 4, 1, 5000), true);
  assert.equal(actor._buffTurns[4], 999);

  actor._buffs = undefined;
  actor._buffTurns = [0, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(clearActorBuffs(actor), true);
  assert.deepEqual(actor._buffs, [0, 0, 0, 0, 0, 0, 0, 0]);

  actor._buffs = undefined;
  actor._buffTurns = undefined;
  assert.equal(clearActorBuffs(actor), true);
  assert.deepEqual(actor._buffs, [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(actor._buffTurns, [0, 0, 0, 0, 0, 0, 0, 0]);

  assert.equal(clearActorBuffs(null), false);

  const throwing = makeActor({
    refresh() {
      throw new Error("refresh failed");
    },
  });
  assert.equal(setActorBuff(throwing, 0, 1, 2), true);
  assert.equal(clearActorBuffs(throwing), true);
});

test("StatsSettingPanel：能力增减益选项与编辑方法", () => {
  const options = StatsSettingPanel.computed.buffLevelOptions.call({});
  assert.equal(options.length, 5);
  assert.equal(options[0].value, -2);
  assert.equal(options[2].value, 0);
  assert.equal(options[0].title, "-2 (×0.50)");
  assert.equal(options[4].title, "+2 (×1.50)");

  const watchPanel = { selectedSubTab: "equipment", highlightStat: "" };
  assert.equal(
    StatsSettingPanel.methods.buffWatchField.call(watchPanel, {
      field: "atk",
    }),
    "buffatk",
  );
  assert.equal(
    StatsSettingPanel.methods.buffWatchField.call(
      watchPanel,
      { field: "atk" },
      true,
    ),
    "buffturnsatk",
  );
  assert.equal(
    StatsSettingPanel.methods.buffWatchField.call(watchPanel, {}),
    "",
  );
  StatsSettingPanel.methods.focusInitialStat.call(watchPanel, "buffatk");
  assert.equal(watchPanel.selectedSubTab, "states");
  assert.equal(watchPanel.highlightStat, "buffatk");
  StatsSettingPanel.methods.focusInitialStat.call(watchPanel, "buffturnsdef");
  assert.equal(watchPanel.selectedSubTab, "states");
  StatsSettingPanel.methods.focusInitialStat.call(watchPanel, "atk");
  assert.equal(watchPanel.selectedSubTab, "attributes");

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {};

  const actor = makeActor();
  const panel = {
    ...StatsSettingPanel.methods,
    initializeVariables() {},
  };
  const item = { _actor: actor, id: 1 };
  const buff = { id: 2, level: 0, turns: 0 };

  panel.onBuffLevelChange(item, buff, 2);
  assert.equal(actor._buffs[2], 2);
  assert.equal(actor._buffTurns[2], 1);

  const buffed = { id: 2, level: 2, turns: "5" };
  panel.onBuffTurnsChange(item, buffed);
  assert.equal(actor._buffTurns[2], 5);

  buffed.turns = "";
  panel.onBuffTurnsChange(item, buffed);
  assert.equal(actor._buffTurns[2], 1);

  panel.onBuffTurnsChange(item, { id: 2, level: 0, turns: "9" });
  assert.equal(actor._buffTurns[2], 1);
  assert.equal(actor._buffs[2], 2);

  const alerts = [];
  Alert.setHandler((level, message) => alerts.push({ level, message }));

  panel.onBuffLevelChange(item, buff, 0);
  assert.equal(actor._buffs[2], 0);

  panel.onBuffLevelChange(item, buff, -1);
  panel.onClearBuffs(item);
  assert.equal(actor._buffs[2], 0);
  assert.equal(actor._buffTurns[2], 0);
  assert.equal(alerts.at(-1).level, "success");

  delete globalThis.$gamePlayer;
  panel.onBuffLevelChange(item, buff, 1);
  assert.equal(actor._buffs[2], 0);
  buffed.turns = "3";
  panel.onBuffTurnsChange(item, buffed);
  assert.equal(actor._buffTurns[2], 0);
  panel.onClearBuffs(item);
  assert.equal(alerts.at(-1).level, "warn");
});
