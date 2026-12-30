import assert from "node:assert/strict";

// 监视面板：各类监视项的新增 / 去重 / 值同步 / 写回、别名、排序、搜索、
// 浮层设置与清理，并验证列表和浮层设置落盘。
export function registerWatcherPanel({ test, page }) {
  test("监视面板：多类型监视项 / 去重 / 写回 / 别名排序 / 搜索与浮层设置", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const base = document.baseURI;
      const { WatchService } = await import(
        new URL("cheat/js/WatchService.js", base).href
      );
      const { getCheatSettingsPath } = await import(
        new URL("cheat/init/setup.js", base).href
      );
      const fs = require("fs");

      const clone = (value) => JSON.parse(JSON.stringify(value));
      const originalEntries = clone(WatchService.getEntries());
      const originalOverlay = { ...WatchService.readOverlaySettings() };

      const variableNames = $dataSystem.variables || [];
      let variableId = 0;

      for (let id = 1; id < variableNames.length; id++) {
        if (variableNames[id]) {
          variableId = id;
          break;
        }
      }

      if (!variableId && variableNames.length > 1) {
        variableId = 1;
      }

      const switchNames = $dataSystem.switches || [];
      let switchId = 0;

      for (let id = 1; id < switchNames.length; id++) {
        if (switchNames[id]) {
          switchId = id;
          break;
        }
      }

      const actor = $gameParty.members()[0];
      const items = $dataItems || [];
      const item = items.find((entry) => entry && entry.id > 0 && entry.name);

      if (!variableId || !switchId || !actor || !item) {
        throw new Error("测试游戏缺少可监视的数据");
      }

      const actorId = actor.actorId();
      const originalSwitch = !!$gameSwitches.value(switchId);
      const originalVariable = $gameVariables.value(variableId);
      const originalActorHp = actor.hp;
      const originalGold = $gameParty.gold();

      let panel = null;

      try {
        WatchService.clear();
        WatchService.writeOverlaySettings({
          enabled: false,
          opacity: 0.9,
          x: null,
          y: null,
          interactive: true,
          collapsed: false,
        });
        $gameSwitches.setValue(switchId, true);
        $gameVariables.setValue(variableId, 123);
        $gameParty._gold = 500;

        panel = await api.openPanel("watcher-panel", "WatcherPanel");
        await api.waitFor(() => Array.isArray(panel.rows), 5000, 50);

        const initialRows = panel.rows.length;

        // 1. 添加开关、变量、角色、物品、全局路径、系统统计六类监视项
        panel.typeToAdd = "switch";
        panel.idToAdd = String(switchId);
        panel.addWatch();

        // 重复添加会被拒绝
        panel.typeToAdd = "switch";
        panel.idToAdd = String(switchId);
        panel.addWatch();
        const rowsAfterDuplicate = panel.rows.length;

        panel.typeToAdd = "variable";
        panel.idToAdd = String(variableId);
        panel.addWatch();

        panel.typeToAdd = "actor";
        panel.actorIdToAdd = String(actorId);
        panel.actorFieldToAdd = "hp";
        panel.addWatch();

        panel.typeToAdd = "item";
        panel.itemIdToAdd = String(item.id);
        panel.addWatch();

        panel.typeToAdd = "global";
        panel.globalPathToAdd = "$gameParty._gold";
        panel.addWatch();

        panel.typeToAdd = "system";
        panel.systemFieldToAdd = "gold";
        panel.addWatch();

        const rows = panel.rows;
        const keyOf = (type, extra) =>
          rows.find(
            (row) =>
              row.type === type &&
              (extra === undefined ||
                (typeof extra === "function" ? extra(row) : row.id === extra)),
          )?.key;
        const switchKey = keyOf("switch", switchId);
        const variableKey = keyOf("variable", variableId);
        const actorKey = keyOf("actor", (row) => row.field === "hp");
        const itemKey = keyOf("item", item.id);
        const globalKey = keyOf("global");
        const systemKey = keyOf("system");

        const afterAdd = {
          count: rows.length,
          rowsAfterDuplicate,
          types: [...new Set(rows.map((row) => row.type))].sort(),
          switchValue: panel.rows.find((row) => row.key === switchKey)?.value,
          variableValue: panel.rows.find((row) => row.key === variableKey)
            ?.value,
          actorValueText: panel.rows.find((row) => row.key === actorKey)
            ?.valueText,
          globalValueText: panel.rows.find((row) => row.key === globalKey)
            ?.valueText,
          systemValueText: panel.rows.find((row) => row.key === systemKey)
            ?.valueText,
        };

        // 2. 游戏改值后刷新同步；通过面板编辑写回游戏
        $gameVariables.setValue(variableId, 777);
        $gameParty._gold = 600;
        panel.refresh();
        const refreshedVariable = panel.rows.find(
          (row) => row.key === variableKey,
        );
        const refreshedGlobal = panel.rows.find((row) => row.key === globalKey);
        const refreshedSystem = panel.rows.find((row) => row.key === systemKey);

        // refresh 会原地更新行对象，先把刷新后的值记下来再做写回操作。
        const refreshed = {
          variable: refreshedVariable?.value,
          variableText: refreshedVariable?.valueText,
          globalText: refreshedGlobal?.valueText,
          systemText: refreshedSystem?.valueText,
        };

        panel.onValueChange(refreshedVariable, 654);
        const variableAfterWrite = $gameVariables.value(variableId);
        const variableRowAfterWrite = panel.rows.find(
          (row) => row.key === variableKey,
        );

        const switchRow = panel.rows.find((row) => row.key === switchKey);
        panel.onValueChange(switchRow, false);
        const switchAfterWrite = !!$gameSwitches.value(switchId);
        const switchRowAfterWrite = panel.rows.find(
          (row) => row.key === switchKey,
        );

        // 3. 别名
        const defaultNameBefore = switchRow.defaultName;
        panel.startAliasEdit(panel.rows.find((row) => row.key === switchKey));
        panel.aliasDraft = "Main Switch";
        panel.commitAlias(panel.rows.find((row) => row.key === switchKey));
        const aliasedRow = panel.rows.find((row) => row.key === switchKey);
        const entriesAfterAlias = WatchService.getEntries();
        const watcherFile = getCheatSettingsPath("watcher.json");
        const watcherFileText = fs.existsSync(watcherFile)
          ? fs.readFileSync(watcherFile, "utf8")
          : "";

        // 4. 排序
        const firstKey = panel.rows[0].key;
        const secondKey = panel.rows[1].key;
        panel.moveWatch(panel.rows[1], -1);
        const movedOrder = panel.rows.slice(0, 2).map((row) => row.key);
        panel.moveWatch(panel.rows[1], -1);
        const restoredOrder = panel.rows.slice(0, 2).map((row) => row.key);

        // 5. 搜索过滤
        panel.search = "Main Switch";
        const searchAlias = panel.filteredTableItems.map((row) => row.key);
        panel.search = "no-such-watch";
        const searchMiss = panel.filteredTableItems.length;
        panel.search = "";
        panel.refresh();

        // 6. 浮层设置与位置重置
        panel.onOverlayChange("enabled", true);
        panel.onOverlayChange("opacity", 0.55);
        panel.onOverlayChange("x", 120);
        panel.onOverlayChange("y", 80);
        panel.onOverlayChange("interactive", false);
        panel.onOverlayChange("collapsed", true);
        const overlaySet = { ...panel.overlay };
        const overlayPersisted = WatchService.readOverlaySettings();
        panel.resetOverlayPosition();
        const overlayReset = { ...panel.overlay };

        // 7. 删除单个与清空
        const itemRow = panel.rows.find((row) => row.key === itemKey);
        panel.removeWatch(itemRow);
        const countAfterRemove = panel.rows.length;
        const entriesAfterRemove = WatchService.getEntries().map(
          (entry) => `${entry.type}:${entry.id ?? entry.field ?? ""}`,
        );
        panel.clearAll();
        const afterClear = {
          rows: panel.rows.length,
          entries: WatchService.getEntries().length,
        };

        return {
          initialRows,
          afterAdd,
          refreshed,
          writes: {
            variableAfterWrite,
            variableRowValue: variableRowAfterWrite?.value,
            switchAfterWrite,
            switchRowValue: switchRowAfterWrite?.value,
          },
          alias: {
            defaultNameBefore,
            switchName: String(switchNames[switchId] || ""),
            alias: aliasedRow?.alias,
            name: aliasedRow?.name,
            defaultName: aliasedRow?.defaultName,
            entryAlias: entriesAfterAlias.find(
              (entry) =>
                entry.type === "switch" && Number(entry.id) === switchId,
            )?.alias,
            persisted: watcherFileText.includes("Main Switch"),
          },
          order: { firstKey, secondKey, movedOrder, restoredOrder },
          search: { searchAlias, switchKey, searchMiss },
          overlay: {
            set: overlaySet,
            persisted: overlayPersisted,
            reset: overlayReset,
          },
          expected: {
            actorHpText: String(originalActorHp),
            switchName: String(switchNames[switchId] || ""),
          },
          cleanup: {
            countAfterRemove,
            entriesAfterRemove,
            itemRemoved: !entriesAfterRemove.some((value) =>
              value.startsWith("item:"),
            ),
            afterClear,
          },
        };
      } finally {
        $gameSwitches.setValue(switchId, originalSwitch);
        $gameVariables.setValue(variableId, originalVariable);
        actor.setHp(originalActorHp);
        $gameParty._gold = originalGold;

        WatchService.clear();

        for (const entry of originalEntries) {
          WatchService.add(entry);
        }

        WatchService.writeOverlaySettings(originalOverlay);

        if (panel) {
          try {
            panel.search = "";
            panel.refresh();
          } catch (error) {
            // ignore
          }
        }
      }
    });

    assert.equal(result.initialRows, 0, "开始测试时监视列表应为空");
    assert.equal(result.afterAdd.rowsAfterDuplicate, 1, "重复开关不应重复加入");
    assert.equal(result.afterAdd.count, 6, "没有成功添加六类监视项");
    assert.deepEqual(result.afterAdd.types, [
      "actor",
      "global",
      "item",
      "switch",
      "system",
      "variable",
    ]);
    assert.equal(result.afterAdd.switchValue, true, "开关初始值不正确");
    assert.equal(result.afterAdd.variableValue, 123, "变量初始值不正确");
    assert.equal(
      result.afterAdd.actorValueText,
      result.expected.actorHpText,
      "角色 HP 值文本不正确",
    );
    assert.ok(
      result.afterAdd.globalValueText.includes("500"),
      "全局路径值不正确",
    );
    assert.ok(
      result.afterAdd.systemValueText.includes("500"),
      "系统统计值不正确",
    );

    assert.equal(result.refreshed.variable, 777, "游戏改值后面板没有同步");
    assert.equal(result.refreshed.variableText, "777");
    assert.ok(
      result.refreshed.globalText.includes("600"),
      "全局路径没有同步金币",
    );
    assert.ok(
      result.refreshed.systemText.includes("600"),
      "系统统计没有同步金币",
    );

    assert.equal(result.writes.variableAfterWrite, 654, "编辑变量没有写回游戏");
    assert.equal(result.writes.variableRowValue, 654, "编辑后行值没有刷新");
    assert.equal(result.writes.switchAfterWrite, false, "编辑开关没有写回游戏");
    assert.equal(result.writes.switchRowValue, false, "开关行没有刷新");

    assert.equal(result.alias.alias, "Main Switch");
    assert.equal(result.alias.name, "Main Switch");
    assert.equal(result.alias.defaultName, result.alias.switchName);
    assert.equal(result.alias.defaultNameBefore, result.alias.switchName);
    assert.equal(result.alias.entryAlias, "Main Switch");
    assert.equal(result.alias.persisted, true, "别名没有写入 watcher.json");

    assert.deepEqual(result.order.movedOrder, [
      result.order.secondKey,
      result.order.firstKey,
    ]);
    assert.deepEqual(result.order.restoredOrder, [
      result.order.firstKey,
      result.order.secondKey,
    ]);

    assert.deepEqual(result.search.searchAlias, [result.search.switchKey]);
    assert.equal(result.search.searchMiss, 0, "不存在的关键词应搜索为空");

    assert.equal(result.overlay.set.enabled, true);
    assert.equal(result.overlay.set.opacity, 0.55);
    assert.equal(result.overlay.set.x, 120);
    assert.equal(result.overlay.set.y, 80);
    assert.equal(result.overlay.set.interactive, false);
    assert.equal(result.overlay.set.collapsed, true);
    assert.deepEqual(result.overlay.persisted, result.overlay.set);
    assert.equal(result.overlay.reset.x, null, "重置位置没有清空 x");
    assert.equal(result.overlay.reset.y, null, "重置位置没有清空 y");
    assert.equal(result.overlay.reset.enabled, true, "重置位置不应关闭浮层");

    assert.equal(result.cleanup.countAfterRemove, 5, "删除单个监视项失败");
    assert.equal(result.cleanup.itemRemoved, true, "删除后条目仍存在于存储");
    assert.equal(result.cleanup.afterClear.rows, 0, "清空后面板仍有行");
    assert.equal(result.cleanup.afterClear.entries, 0, "清空后存储仍有条目");
  });
}
