import assert from "node:assert/strict";

// 敌群面板交互：搜索 / 排序 / 分页以及发起战斗 / 自定义战斗的确认对话框取消。
export function registerTroopPanel({ test, page }) {
  test("敌群面板：搜索过滤 / 排序分页 / 确认对话框取消不进入战斗", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("troop-panel", "TroopPanel");
      const ready = await api.waitFor(
        () => panel.troops.length > 0 && panel.enemyOptions.length > 0,
        10000,
        100,
      );

      if (!ready) {
        throw new Error("敌群面板没有加载数据");
      }

      const original = {
        itemsPerPage: panel.pagination.itemsPerPage,
        page: panel.pagination.page,
        sortBy: panel.sortBy,
      };

      try {
        const first =
          panel.troops.find((troop) => troop.name) || panel.troops[0];
        const searchTerm = String(first.name).slice(0, 4);

        panel.search = searchTerm;
        await panel.$nextTick();
        const searchHits = panel.filteredTroops.map((troop) => troop.id);
        const searchMatched = searchHits.includes(first.id);

        panel.search = "__no_such_troop__";
        await panel.$nextTick();
        const searchMiss = panel.filteredTroops.length;

        panel.search = "";
        await panel.$nextTick();

        // 客户端分页
        panel.pagination.itemsPerPage = 1;
        panel.pagination.page = 1;
        await panel.$nextTick();
        const pageCountWithOne = panel.pageCount;
        panel.jumpToPage(pageCountWithOne);
        await panel.$nextTick();
        const lastPageLength = panel.pagedTroops.length;
        const lastPageId = panel.pagedTroops[0]?.id;
        const expectedLastId =
          panel.sortedTroops[panel.sortedTroops.length - 1]?.id;

        // 名称排序
        panel.pagination.page = 1;
        panel.onSortChange([{ key: "name", order: "asc" }]);
        await panel.$nextTick();
        const comparator = panel.sortComparators.name;
        const names = panel.sortedTroops.map((troop) => troop.name);
        let sortedCorrectly = true;

        for (let index = 1; index < names.length; index++) {
          if (comparator(names[index - 1], names[index]) > 0) {
            sortedCorrectly = false;
            break;
          }
        }

        const sortedIds = panel.sortedTroops.map((troop) => troop.id);

        panel.onSortChange([]);
        panel.pagination.itemsPerPage = original.itemsPerPage;
        panel.pagination.page = original.page;
        await panel.$nextTick();

        // 准备可发起战斗的状态（清掉残留事件 / 消息等待）
        const readyToBattle = await api.waitFor(
          () => {
            if ($gameMap?._interpreter?.isRunning?.()) {
              $gameMap._interpreter.clear();
            }

            for (const event of $gameMap?.events?.() || []) {
              if (event._starting) event._starting = false;
            }

            if ($gameMessage?.isBusy?.()) {
              $gameMessage.clear();
            }

            panel.refresh();
            return panel.canStartBattle;
          },
          8000,
          100,
        );

        let troopDialog = null;
        let customDialog = null;

        if (readyToBattle) {
          const troop = panel.troops.find(
            (row) =>
              row.members.length > 0 &&
              row.members.some((member) => member.enemyId > 0),
          );

          if (troop) {
            panel.confirmStartTroop(troop);
            await panel.$nextTick();
            const dialog = api.panel("ConfirmDialog");
            const cancel = dialog?.options?.actions?.find(
              (item) => item.icon === "mdi-close",
            );
            troopDialog = {
              shown: !!dialog?.showDialog,
              message: dialog?.options?.message || "",
              hasConfirm: !!dialog?.options?.actions?.some(
                (item) => item.icon === "mdi-sword",
              ),
              cancelLabel: cancel?.label || "",
            };
            cancel?.action?.();
            await panel.$nextTick();
            troopDialog.closedAfterCancel =
              !api.panel("ConfirmDialog")?.showDialog;
          }

          panel.customEnemyIds = [panel.enemyOptions[0].id];
          panel.confirmStartCustom();
          await panel.$nextTick();
          const dialog = api.panel("ConfirmDialog");
          const cancel = dialog?.options?.actions?.find(
            (item) => item.icon === "mdi-close",
          );
          customDialog = {
            shown: !!dialog?.showDialog,
            message: dialog?.options?.message || "",
            hasConfirm: !!dialog?.options?.actions?.some(
              (item) => item.icon === "mdi-sword",
            ),
          };
          cancel?.action?.();
          await panel.$nextTick();
          customDialog.closedAfterCancel =
            !api.panel("ConfirmDialog")?.showDialog;
          panel.customEnemyIds = [];
        }

        const sceneAfter = SceneManager._scene?.constructor?.name || "";
        const inBattleAfter = !!$gameParty?.inBattle?.();

        return {
          firstId: first.id,
          searchMatched,
          searchHitCount: searchHits.length,
          searchMiss,
          pageCountWithOne,
          lastPageLength,
          lastPageId,
          expectedLastId,
          sortedCorrectly,
          sortedIds,
          readyToBattle: !!readyToBattle,
          troopDialog,
          customDialog,
          sceneAfter,
          inBattleAfter,
        };
      } finally {
        panel.search = "";
        panel.onSortChange(original.sortBy || []);
        panel.pagination.itemsPerPage = original.itemsPerPage;
        panel.pagination.page = original.page;
        panel.customEnemyIds = [];
      }
    });

    assert.equal(result.searchMatched, true, "按敌群名称搜索没有找到目标");
    assert.ok(result.searchHitCount >= 1);
    assert.equal(result.searchMiss, 0, "不存在敌群的关键词应返回空");
    assert.ok(result.pageCountWithOne >= 1, "分页页数不正确");
    assert.equal(result.lastPageLength, 1, "最后一页应只有一条记录");
    assert.equal(
      result.lastPageId,
      result.expectedLastId,
      "翻到最后一页的记录不正确",
    );
    assert.equal(result.sortedCorrectly, true, "按名称升序排序不正确");
    assert.equal(result.sortedIds.length > 0, true);

    assert.equal(result.readyToBattle, true, "当前状态无法发起敌群战斗");
    assert.equal(result.troopDialog?.shown, true, "发起敌群战斗没有确认框");
    assert.ok(result.troopDialog?.hasConfirm, "敌群战斗确认框缺少确认按钮");
    assert.ok(result.troopDialog?.cancelLabel, "敌群战斗确认框缺少取消按钮");
    assert.equal(result.troopDialog?.closedAfterCancel, true);
    assert.equal(result.customDialog?.shown, true, "自定义战斗没有确认框");
    assert.equal(result.customDialog?.hasConfirm, true);
    assert.equal(result.customDialog?.closedAfterCancel, true);
    assert.equal(result.sceneAfter, "Scene_Map", "取消后不应离开地图");
    assert.equal(result.inBattleAfter, false, "取消后不应进入战斗");
  });
}
