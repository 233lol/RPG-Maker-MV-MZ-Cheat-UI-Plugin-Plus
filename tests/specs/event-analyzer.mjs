import assert from "node:assert/strict";

// 事件分析器：浏览地图 / 公共事件 / 敌群，解析指令树，修改引用值，
// 以及从单条指令开始执行（通过替换解释器 setup 观察实际传入的列表）。
export function registerEventAnalyzer({ test, page }) {
  test("事件分析器：浏览事件 / 指令树 / 引用值 / 监视 / 从单条指令执行", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel(
        "event-analyzer-panel",
        "EventAnalyzerPanel",
      );
      const ready = await api.waitFor(
        () => panel.db && panel.availableMaps.length > 0,
        10000,
        100,
      );

      if (!ready) {
        throw new Error("事件分析器没有加载数据库");
      }

      panel.reload();
      panel.entryMode = "browse";
      panel.rootType = "common";
      await panel.onRootTypeChange();

      const browseReady = await api.waitFor(
        () => panel.browseRows.length > 0,
        10000,
        100,
      );

      if (!browseReady) {
        throw new Error("公共事件列表为空");
      }

      // 找一个真正带可执行指令的公共事件（只有 code 0 终止符的空事件跳过）。
      let commonRow = null;

      for (const row of panel.browseRows.slice(0, 50)) {
        const record = panel.db.getCommonEvent(row.id);

        if (
          record &&
          Array.isArray(record.list) &&
          record.list.some((command) => command && command.code !== 0)
        ) {
          commonRow = row;
          break;
        }
      }

      if (!commonRow) {
        throw new Error("没有带指令的公共事件");
      }

      panel.selectBrowse(commonRow);
      await api.waitFor(() => panel.hasSelection, 5000, 50);

      const common = {
        kind: panel.selectedKind,
        title: panel.selectedTitle,
        commands: panel.commandCount,
        treeRows: panel.treeRows.length,
        trigger: panel.triggerLabel,
        sourceIsSelectedList:
          panel.sourceListForRow(null) === panel.selectedCommandList,
      };

      // 引用值写回游戏 + 监视开关。优先使用事件里真实引用的开关 / 变量；
      // 没有引用时退回到 1 号开关，仍然验证面板的连接逻辑。
      const reference = panel.referenceRows.find(
        (row) =>
          (row.type === "switch" || row.type === "variable") && row.id > 0,
      ) ?? {
        type: "switch",
        id: 1,
        label: "Switch 1",
        value: !!$gameSwitches.value(1),
        watched: false,
      };
      const referenceResult = { tested: false };

      if (reference) {
        const isSwitch = reference.type === "switch";
        const read = (value) =>
          isSwitch
            ? !!$gameSwitches.value(value.id)
            : Number($gameVariables.value(value.id)) || 0;
        const originalValue = read(reference);
        const nextValue = isSwitch ? !originalValue : originalValue + 1;

        try {
          panel.onReferenceChange(reference, nextValue);
          referenceResult.tested = true;
          referenceResult.type = reference.type;
          referenceResult.changed = read(reference) === nextValue;
          referenceResult.rowValue = reference.value;

          const watchedBefore = !!reference.watched;
          panel.toggleWatch(reference);
          referenceResult.watchChanged = !!reference.watched !== watchedBefore;
          panel.toggleWatch(reference);
          referenceResult.watchRestored = !!reference.watched === watchedBefore;
        } finally {
          panel.onReferenceChange(reference, originalValue);
        }
      }

      // 从单条指令开始执行：只观察传给解释器的列表，不真的运行事件。
      const interpreter = $gameMap._interpreter;
      const originalSetup = interpreter.setup;
      const originalIsRunning = interpreter.isRunning;
      let captured = null;

      interpreter.setup = function (list, eventId) {
        captured = {
          list: Array.isArray(list) ? list.slice() : list,
          eventId,
        };
      };
      interpreter.isRunning = () => false;

      try {
        panel.selectedKind = "map";
        panel.selectedMapId = $gameMap.mapId();
        panel.selectedEventId = 0;
        panel.selectedCommandList = [
          { code: 101, indent: 0, parameters: ["ignored"] },
          { code: 401, indent: 0, parameters: ["from-node"] },
          { code: 0, indent: 0, parameters: [] },
        ];

        const row = { commandIndex: 1, eventKey: "map", depth: 0 };
        panel.runFromNode(row);
        const fromNodeConfirm = panel.confirmRun;
        panel.runCommands();
        const fromNode = {
          confirm: fromNodeConfirm,
          count: captured?.list?.length ?? 0,
          firstCode: captured?.list?.[0]?.code,
          eventId: captured?.eventId,
        };

        captured = null;
        panel.runWholePage();
        const wholeConfirm = panel.confirmRun;
        panel.runCommands();
        const whole = {
          confirm: wholeConfirm,
          count: captured?.list?.length ?? 0,
          firstCode: captured?.list?.[0]?.code,
        };

        // 其他地图的事件必须拒绝执行。
        captured = null;
        panel.selectedMapId = $gameMap.mapId() + 1;
        panel.runWholePage();
        panel.runCommands();
        const otherMapRejected = captured === null;
        panel.selectedMapId = $gameMap.mapId();

        // 敌群浏览
        panel.entryMode = "browse";
        panel.rootType = "battle";
        await panel.onRootTypeChange();
        await api.waitFor(() => panel.browseRows.length > 0, 5000, 50);
        panel.selectBrowse(panel.browseRows[0]);
        await api.waitFor(() => panel.selectedKind === "battle", 5000, 50);
        const battle = {
          kind: panel.selectedKind,
          title: panel.selectedTitle,
          pages: panel.pageOptions.length,
          trigger: panel.triggerLabel,
        };

        return {
          common,
          referenceResult,
          fromNode,
          whole,
          otherMapRejected,
          battle,
        };
      } finally {
        interpreter.setup = originalSetup;

        if (originalIsRunning) {
          interpreter.isRunning = originalIsRunning;
        } else {
          delete interpreter.isRunning;
        }
      }
    });

    assert.equal(result.common.kind, "common");
    assert.ok(result.common.commands > 0, "公共事件没有解析出指令");
    assert.ok(result.common.treeRows > 0, "公共事件没有指令树");
    assert.equal(result.common.sourceIsSelectedList, true);

    assert.equal(
      result.referenceResult.tested,
      true,
      "公共事件没有可测试的开关 / 变量引用",
    );
    assert.equal(result.referenceResult.changed, true, "引用值没有写回游戏");
    assert.equal(result.referenceResult.watchChanged, true, "监视开关没有切换");
    assert.equal(
      result.referenceResult.watchRestored,
      true,
      "监视开关没有还原",
    );

    assert.equal(result.fromNode.confirm, true, "从单条指令执行没有确认提示");
    assert.equal(result.fromNode.count, 2, "没有从选中的指令开始截取列表");
    assert.equal(result.fromNode.firstCode, 401);
    assert.equal(result.whole.confirm, true, "整页执行没有确认提示");
    assert.equal(result.whole.count, 3, "整页执行没有传入完整列表");
    assert.equal(result.whole.firstCode, 101);
    assert.equal(result.otherMapRejected, true, "其他地图的事件仍然被执行");

    assert.equal(result.battle.kind, "battle");
    assert.ok(result.battle.pages > 0, "敌群没有事件页");
  });
}
