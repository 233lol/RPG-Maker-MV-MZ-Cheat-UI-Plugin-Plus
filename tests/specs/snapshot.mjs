import assert from "node:assert/strict";

// 快照面板的真实端到端回归：文件持久化、创建 / 重命名 / 对比 / 交换 /
// 删除确认 / 切换面板后的缓存刷新。所有游戏状态与快照文件都会还原。
export function registerSnapshot({ test, page }) {
  test("快照面板：创建 / 重命名 / 与当前对比 / 双快照交换 / 删除确认", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const base = document.baseURI;
      const service = await import(
        new URL("cheat/js/snapshot/SnapshotService.js", base).href
      );
      const { getCheatSettingsPath } = await import(
        new URL("cheat/init/setup.js", base).href
      );
      const fs = require("fs");
      const path = require("path");

      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const plainRow = (row) => (row ? { ...row } : row);
      const readDisk = (id) =>
        JSON.parse(
          fs.readFileSync(
            path.join(getCheatSettingsPath("snapshots"), `${id}.json`),
            "utf8",
          ),
        );

      const variableNames = $dataSystem.variables || [];
      let variableId = 0;

      for (let id = 1; id < variableNames.length; id++) {
        if (variableNames[id]) {
          variableId = id;
          break;
        }
      }

      // 真实游戏可能没有给任何变量命名，退回 1 号变量继续测试。
      if (!variableId && variableNames.length > 1) {
        variableId = 1;
      }

      if (!variableId) {
        throw new Error("测试游戏没有可用变量");
      }

      const switchNames = $dataSystem.switches || [];
      let switchId = 0;

      for (let id = 1; id < switchNames.length; id++) {
        if (switchNames[id]) {
          switchId = id;
          break;
        }
      }

      if (!switchId) {
        throw new Error("测试游戏没有带名字的开关");
      }

      const originalSnapshots = service.readSnapshots();
      const originalVariable = $gameVariables.value(variableId);
      const originalSwitch = !!$gameSwitches.value(switchId);
      const originalGold = $gameParty.gold();

      const restoreState = () => {
        $gameVariables.setValue(variableId, originalVariable);
        $gameSwitches.setValue(switchId, originalSwitch);
        $gameParty._gold = originalGold;
      };

      const cleanupSnapshots = () => {
        try {
          service.writeSnapshots(originalSnapshots);
        } catch (error) {
          // ignore
        }
      };

      let panel = null;

      try {
        service.writeSnapshots([]);
        $gameVariables.setValue(variableId, 100);
        $gameSwitches.setValue(switchId, true);
        $gameParty._gold = 500;

        panel = await api.openPanel("snapshot-panel", "SnapshotPanel");
        const ready = await api.waitFor(
          () =>
            panel.available === true &&
            Array.isArray(panel.snapshots) &&
            panel.snapshots.length === 0,
          10000,
          50,
        );

        if (!ready) {
          throw new Error("快照面板没有就绪");
        }

        // 1. 通过面板创建第一份快照，并验证文件落盘与名称 / 说明
        panel.takeSnapshot();
        await panel.$nextTick();
        const takeDialog = {
          open: panel.renameOpen === true,
          editingId: panel.editingId,
          name: panel.editName,
        };
        panel.editName = "E2E baseline";
        panel.editDescription = "first snapshot";
        panel.saveSnapshotSummary();

        const first = panel.snapshots[0];
        const firstDisk = first ? readDisk(first.id) : null;
        const firstState = {
          count: panel.snapshots.length,
          id: first?.id,
          name: first?.name,
          description: first?.description,
          baseId: panel.baseId,
          targetId: panel.targetId,
          diffTotal: panel.diff?.total ?? null,
          diskName: firstDisk?.name,
          diskDescription: firstDisk?.description,
          diskMapId: firstDisk?.mapId,
          diskVariable: firstDisk?.variables?.[String(variableId)]?.value,
          fileExists: first
            ? fs.existsSync(
                path.join(
                  getCheatSettingsPath("snapshots"),
                  `${first.id}.json`,
                ),
              )
            : false,
        };

        // 2. 修改游戏状态后和当前游戏对比
        $gameVariables.setValue(variableId, 321);
        $gameSwitches.setValue(switchId, false);
        $gameParty._gold = 555;
        panel.tab = "variables";
        // refresh 会丢弃缓存的当前快照并按最新游戏状态重新对比
        panel.refresh();
        await panel.$nextTick();

        const variableRows = panel.diff?.variables || [];
        const switchRows = panel.diff?.switches || [];
        const partyRows = panel.diff?.party || [];
        const modalText =
          document.querySelector("#cheat-modal")?.innerText || "";
        const changedState = {
          total: panel.diff?.total ?? -1,
          breakdown: panel.diff?.breakdown
            ? { ...panel.diff.breakdown }
            : undefined,
          variableRow: plainRow(
            variableRows.find((row) => row.key === String(variableId)),
          ),
          switchRow: plainRow(
            switchRows.find((row) => row.key === String(switchId)),
          ),
          goldRow: plainRow(partyRows.find((row) => row.key === "party:gold")),
          variableRowCount: panel.rows.length,
          tabVariableCount: panel.tabItems.find(
            (item) => item.key === "variables",
          )?.count,
          domHasName: modalText.includes("E2E baseline"),
          domHasVariable: modalText.includes(String(variableId)),
        };

        // 3. 重命名并修改说明，id / 创建时间保持不变
        const createdAt = first.createdAt;
        panel.renameSnapshot(panel.snapshots[0]);
        await panel.$nextTick();
        panel.editName = "Renamed baseline";
        panel.editDescription = "updated description";
        panel.saveSnapshotSummary();

        const renamed = panel.snapshots.find((item) => item.id === first.id);
        const renamedDisk = readDisk(first.id);
        const renameState = {
          name: renamed?.name,
          description: renamed?.description,
          createdAtSame: renamed?.createdAt === createdAt,
          diskName: renamedDisk?.name,
          diskDescription: renamedDisk?.description,
          dialogClosed: panel.renameOpen === false,
        };

        // 4. 创建第二份快照，对比两份历史快照并交换方向
        await sleep(5);
        panel.takeSnapshot();
        panel.editName = "Second snapshot";
        panel.editDescription = "";
        panel.saveSnapshotSummary();

        const snapshotCount = panel.snapshots.length;
        const second = panel.snapshots.find(
          (item) => item.name === "Second snapshot",
        );
        const older = panel.snapshots.find(
          (item) => item.name === "Renamed baseline",
        );

        if (!second || !older) {
          throw new Error("没有创建出两份快照");
        }

        panel.baseId = older.id;
        panel.targetId = second.id;
        panel.compare();

        const ids = { older: older.id, second: second.id };
        const beforeSwap = {
          canSwap: panel.canSwap,
          baseId: panel.baseId,
          targetId: panel.targetId,
          total: panel.diff?.total ?? -1,
          variableRow: plainRow(
            (panel.diff?.variables || []).find(
              (row) => row.key === String(variableId),
            ),
          ),
          goldRow: plainRow(
            (panel.diff?.party || []).find((row) => row.key === "party:gold"),
          ),
        };

        panel.swapCompare();
        const afterSwap = {
          baseId: panel.baseId,
          targetId: panel.targetId,
          total: panel.diff?.total ?? -1,
          variableRow: plainRow(
            (panel.diff?.variables || []).find(
              (row) => row.key === String(variableId),
            ),
          ),
          goldRow: plainRow(
            (panel.diff?.party || []).find((row) => row.key === "party:gold"),
          ),
        };

        // 5. 与当前游戏对比（当前状态与第二份快照一致，先改成其他值）
        $gameVariables.setValue(variableId, 999);
        panel.refresh();
        panel.compareWithCurrent(older);
        const currentState = {
          baseId: panel.baseId,
          targetId: panel.targetId,
          canSwap: panel.canSwap,
          variableRow: plainRow(
            (panel.diff?.variables || []).find(
              (row) => row.key === String(variableId),
            ),
          ),
        };

        // 6. 删除确认对话框：先取消，再确认删除第二份快照
        panel.removeSnapshot(second);
        await panel.$nextTick();
        const dialog = api.panel("ConfirmDialog");
        const dialogShown = !!dialog && dialog.showDialog === true;
        const actionIcons =
          dialog?.options?.actions?.map((item) => item.icon) || [];

        if (dialog) {
          dialog.options.actions
            .find((item) => item.icon === "mdi-close")
            ?.action?.();
        }
        await panel.$nextTick();
        const countAfterCancel = panel.snapshots.length;

        panel.removeSnapshot(second);
        await panel.$nextTick();
        const dialogAgain = api.panel("ConfirmDialog");
        dialogAgain?.options?.actions
          ?.find((item) => item.icon === "mdi-delete-outline")
          ?.action?.();
        await panel.$nextTick();

        const deleteState = {
          dialogShown,
          actionIcons,
          countAfterCancel,
          countAfterDelete: panel.snapshots.length,
          secondFileExists: fs.existsSync(
            path.join(getCheatSettingsPath("snapshots"), `${second.id}.json`),
          ),
          remainingName: panel.snapshots[0]?.name,
        };

        // 7. 切换面板后重新进入，快照从磁盘重新读取
        await api.openPanel("general-panel", "GeneralPanel");
        const reopened = await api.openPanel("snapshot-panel", "SnapshotPanel");
        const reloaded = await api.waitFor(
          () => reopened.snapshots.length === 1 && reopened.baseId === older.id,
          5000,
          50,
        );

        return {
          variableId,
          switchId,
          takeDialog,
          firstState,
          changedState,
          renameState,
          snapshotCount,
          ids,
          beforeSwap,
          afterSwap,
          currentState,
          deleteState,
          reloaded: !!reloaded,
          reloadedName: reopened.snapshots[0]?.name,
        };
      } finally {
        restoreState();
        cleanupSnapshots();

        if (panel) {
          try {
            panel.refresh();
          } catch (error) {
            // ignore
          }
        }
      }
    });

    assert.equal(result.takeDialog.open, true, "点击拍摄后没有打开命名对话框");
    assert.equal(result.takeDialog.editingId, "", "新建快照不应带编辑 id");
    assert.ok(result.takeDialog.name, "拍摄对话框没有默认名称");

    assert.equal(result.firstState.count, 1, "创建第一份快照失败");
    assert.equal(result.firstState.name, "E2E baseline");
    assert.equal(result.firstState.description, "first snapshot");
    assert.equal(result.firstState.baseId, result.firstState.id);
    assert.equal(result.firstState.targetId, "current");
    assert.equal(result.firstState.diffTotal, 0, "同状态快照对比应无差异");
    assert.equal(result.firstState.fileExists, true, "快照文件没有写入磁盘");
    assert.equal(result.firstState.diskName, "E2E baseline");
    assert.equal(result.firstState.diskDescription, "first snapshot");
    assert.ok(result.firstState.diskMapId > 0, "快照没有记录当前地图");
    assert.equal(result.firstState.diskVariable, 100, "快照没有记录变量值");

    assert.ok(result.changedState.total > 0, "修改游戏状态后没有检测到差异");
    assert.equal(result.changedState.variableRow?.before, "100");
    assert.equal(result.changedState.variableRow?.after, "321");
    assert.equal(result.changedState.switchRow?.before?.length > 0, true);
    assert.ok(result.changedState.goldRow, "对比结果缺少金币差异");
    assert.ok(
      String(result.changedState.goldRow?.before).includes("500"),
      `金币差异前值不正确: ${result.changedState.goldRow?.before}`,
    );
    assert.ok(
      String(result.changedState.goldRow?.after).includes("555"),
      `金币差异后值不正确: ${result.changedState.goldRow?.after}`,
    );
    assert.equal(
      result.changedState.variableRowCount,
      1,
      "变量标签页行数不正确",
    );
    assert.equal(
      result.changedState.tabVariableCount,
      1,
      "变量标签页计数不正确",
    );
    assert.equal(result.changedState.domHasName, true, "面板没有显示快照名称");
    assert.equal(
      result.changedState.domHasVariable,
      true,
      "面板没有显示变量行",
    );

    assert.equal(result.renameState.name, "Renamed baseline");
    assert.equal(result.renameState.description, "updated description");
    assert.equal(
      result.renameState.createdAtSame,
      true,
      "重命名改变了创建时间",
    );
    assert.equal(result.renameState.diskName, "Renamed baseline");
    assert.equal(result.renameState.diskDescription, "updated description");
    assert.equal(result.renameState.dialogClosed, true);

    assert.equal(result.snapshotCount, 2, "没有保留两份快照");
    assert.equal(result.beforeSwap.canSwap, true, "两份快照应允许交换");
    assert.equal(result.beforeSwap.baseId, result.ids.older);
    assert.equal(result.beforeSwap.targetId, result.ids.second);
    assert.ok(result.beforeSwap.total > 0, "两份快照之间应存在差异");
    assert.equal(result.beforeSwap.variableRow?.before, "100");
    assert.equal(result.beforeSwap.variableRow?.after, "321");
    assert.ok(String(result.beforeSwap.goldRow?.before).includes("500"));
    assert.ok(String(result.beforeSwap.goldRow?.after).includes("555"));
    assert.equal(result.afterSwap.baseId, result.ids.second);
    assert.equal(result.afterSwap.targetId, result.ids.older);
    assert.ok(result.afterSwap.total > 0, "交换后仍应显示差异");
    assert.equal(result.afterSwap.variableRow?.before, "321");
    assert.equal(result.afterSwap.variableRow?.after, "100");
    assert.ok(String(result.afterSwap.goldRow?.before).includes("555"));
    assert.ok(String(result.afterSwap.goldRow?.after).includes("500"));

    assert.equal(result.currentState.targetId, "current");
    assert.equal(
      result.currentState.canSwap,
      false,
      "和当前游戏对比不应允许交换",
    );
    assert.equal(result.currentState.variableRow?.before, "100");
    assert.equal(result.currentState.variableRow?.after, "999");

    assert.equal(
      result.deleteState.dialogShown,
      true,
      "删除没有弹出确认对话框",
    );
    assert.ok(
      result.deleteState.actionIcons.includes("mdi-delete-outline"),
      "删除确认对话框缺少删除按钮",
    );
    assert.equal(
      result.deleteState.countAfterCancel,
      2,
      "取消删除后快照数量变化",
    );
    assert.equal(result.deleteState.countAfterDelete, 1, "确认后没有删除快照");
    assert.equal(
      result.deleteState.secondFileExists,
      false,
      "被删除的快照文件仍存在",
    );
    assert.equal(result.deleteState.remainingName, "Renamed baseline");

    assert.equal(result.reloaded, true, "重新进入面板后没有从磁盘读取快照");
    assert.equal(result.reloadedName, "Renamed baseline");
  });
}
