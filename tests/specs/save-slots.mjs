import assert from "node:assert/strict";

// 存档槽总览面板：列出空槽位、通过确认对话框写入 / 覆盖 / 读取存档，
// 并校验槽位元数据刷新与读档后游戏状态恢复。
export function registerSaveSlots({ test, page }) {
  test("存档槽面板：槽位列表 / 确认对话框保存与读取 / 覆盖取消", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const base = document.baseURI;
      const { SaveBackupCheat: Backups } = await import(
        new URL("cheat/init/setup.js", base).href
      );
      const fs = require("fs");

      const slot = api.findFreeSlots(1)[0];

      if (!slot) {
        throw new Error("没有空闲存档槽用于测试");
      }

      const originalGold = $gameParty.gold();
      const readGold = () => {
        try {
          const text = Backups.readSaveText(slot);
          if (!text) return null;
          const data = JSON.parse(text);
          return data.party?._gold ?? data.party?.gold ?? null;
        } catch (error) {
          return null;
        }
      };
      const waitMapReady = () => api.settleMapScene(15000);

      let panel = null;

      try {
        // 读档前先确保当前 Scene_Map 已完整初始化（_mapNameWindow 存在），
        // 否则快速读档里的 SceneManager.goto 会在 Scene_Map.stop 抛错。
        await api.settleMapScene(15000);

        panel = await api.openPanel("save-slot-panel", "SaveSlotPanel");
        const ready = await api.waitFor(
          () =>
            panel.ready === true &&
            panel.available === true &&
            panel.slots.length > 0,
          10000,
          100,
        );

        if (!ready) {
          throw new Error("存档槽面板没有就绪");
        }

        const freeRow = panel.slots.find((row) => row.slot === slot);
        const initial = {
          totalSlots: panel.slots.length,
          slot,
          exists: freeRow?.exists,
          isCurrent: freeRow?.isCurrent,
          currentSlotBefore: panel.currentSlot,
          currentRowSlot:
            panel.slots.find((row) => row.isCurrent)?.slot ?? null,
          mapText: freeRow?.mapText,
        };

        // 1. 通过确认对话框保存一个新槽位
        $gameParty._gold = 4321;
        panel.saveSlot(freeRow);
        await panel.$nextTick();
        const saveDialog = api.panel("ConfirmDialog");
        const saveDialogActions =
          saveDialog?.options?.actions?.map((item) => item.icon) || [];

        saveDialog?.options?.actions
          ?.find((item) => item.icon === "mdi-content-save-plus")
          ?.action?.();
        await panel.$nextTick();

        const saved = await api.waitFor(() => readGold() === 4321, 15000, 100);
        const rowUpdated = await api.waitFor(
          () => panel.slots.find((row) => row.slot === slot)?.exists === true,
          15000,
          100,
        );
        const savedRow = panel.slots.find((row) => row.slot === slot);
        const afterSave = {
          saved: !!saved,
          rowUpdated: !!rowUpdated,
          hasSave: Backups.hasSave(slot),
          mapText: savedRow?.mapText,
          playtimeText: savedRow?.playtimeText,
          savedAtText: savedRow?.savedAtText,
          sizeText: savedRow?.sizeText,
          currentSlot: panel.currentSlot,
          currentRowSlot:
            panel.slots.find((row) => row.isCurrent)?.slot ?? null,
          loadedSlot: Backups.getLoadedSlot(),
          isCurrent: savedRow?.isCurrent,
        };

        // 2. 取消覆盖保存不会改写存档内容
        $gameParty._gold = 7777;
        const overwriteRow = panel.slots.find((row) => row.slot === slot);
        panel.saveSlot(overwriteRow);
        await panel.$nextTick();
        const overwriteDialog = api.panel("ConfirmDialog");
        const overwriteMessage = overwriteDialog?.options?.message || "";
        overwriteDialog?.options?.actions
          ?.find((item) => item.icon === "mdi-close")
          ?.action?.();
        await panel.$nextTick();
        const goldAfterCancel = readGold();

        // 3. 通过确认对话框读取存档，金币恢复到写入时的值
        $gameParty._gold = 1;
        panel.loadSlot(panel.slots.find((row) => row.slot === slot));
        await panel.$nextTick();
        const loadDialog = api.panel("ConfirmDialog");
        const loadDialogActions =
          loadDialog?.options?.actions?.map((item) => item.icon) || [];

        loadDialog?.options?.actions
          ?.find((item) => item.icon === "mdi-download")
          ?.action?.();
        await panel.$nextTick();

        const restored = await api.waitFor(
          () => $gameParty.gold() === 4321,
          15000,
          100,
        );
        await waitMapReady();
        const rowAfterLoad = await api.waitFor(
          () => panel.slots.find((row) => row.slot === slot)?.exists === true,
          10000,
          100,
        );

        return {
          initial,
          saveDialogActions,
          afterSave,
          overwriteMessage,
          goldAfterCancel,
          loadDialogActions,
          restored: !!restored,
          rowAfterLoad: !!rowAfterLoad,
          finalGold: $gameParty.gold(),
        };
      } finally {
        $gameParty._gold = originalGold;
        $gamePlayer.clearTransferInfo();

        const file = Backups.getSaveFilePath(slot);

        if (file) {
          for (const candidate of [file, `${file}.bak`, `${file}_`]) {
            try {
              fs.unlinkSync(candidate);
            } catch (error) {
              // ignore
            }
          }
        }

        if (panel) {
          try {
            panel.initializeVariables();
          } catch (error) {
            // ignore
          }
        }

        await waitMapReady();
      }
    });

    assert.ok(result.initial.totalSlots > 0, "存档槽列表为空");
    assert.equal(result.initial.exists, false, "测试槽位一开始应是空槽");
    assert.equal(
      result.initial.isCurrent,
      result.initial.currentSlotBefore === result.initial.slot,
      "当前槽标记与 currentSlot 不一致",
    );
    assert.equal(
      result.initial.currentRowSlot,
      result.initial.currentSlotBefore > 0
        ? result.initial.currentSlotBefore
        : null,
      "初始当前槽高亮行与 currentSlot 不一致",
    );

    assert.ok(
      result.saveDialogActions.includes("mdi-content-save-plus"),
      "新建存档确认框缺少保存按钮",
    );
    assert.equal(result.afterSave.saved, true, "通过面板保存存档失败");
    assert.equal(result.afterSave.rowUpdated, true, "保存后槽位行没有刷新");
    assert.equal(result.afterSave.hasSave, true, "引擎没有检测到存档文件");
    assert.ok(
      result.afterSave.mapText && result.afterSave.mapText !== "-",
      `槽位缺少地图信息: ${result.afterSave.mapText}`,
    );
    assert.ok(
      result.afterSave.sizeText && result.afterSave.sizeText !== "-",
      `槽位缺少大小信息: ${result.afterSave.sizeText}`,
    );
    assert.equal(
      result.afterSave.currentSlot,
      result.afterSave.loadedSlot,
      "面板当前槽位与引擎读到的槽位不一致",
    );
    assert.equal(
      result.afterSave.currentRowSlot,
      result.afterSave.currentSlot > 0 ? result.afterSave.currentSlot : null,
      "当前槽位高亮标记不正确",
    );

    assert.match(
      result.overwriteMessage,
      new RegExp(String(result.initial.slot)),
    );
    assert.equal(result.goldAfterCancel, 4321, "取消覆盖后存档内容被改写");

    assert.ok(
      result.loadDialogActions.includes("mdi-download"),
      "读档确认框缺少读取按钮",
    );
    assert.equal(result.restored, true, "通过面板读取存档没有恢复金币");
    assert.equal(result.finalGold, 4321);
    assert.equal(result.rowAfterLoad, true, "读档后槽位列表没有刷新");
  });
}
