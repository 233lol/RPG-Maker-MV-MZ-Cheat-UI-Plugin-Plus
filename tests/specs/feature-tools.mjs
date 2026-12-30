import assert from "node:assert/strict";

// 全局变量收藏 / 撤销、物品锁定、事件工具、游戏统计面板的端到端冒烟测试。
// 所有会改动游戏状态的步骤都在 finally 里恢复原值。
export function registerFeatureTools({ test, page }) {
  test("全局变量面板：收藏完整路径并撤销修改", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const key = "__cheatTestFavoriteAndUndo";
      const panel = await api.openPanel(
        "global-variable-panel",
        "GlobalVariablePanel",
      );

      await api.waitFor(() => panel.initialLoaded, 15000, 100);
      window[key] = { value: 1, other: 2 };
      panel.reloadRootGlobals(true);
      panel.navigateTo([]);

      try {
        const rootEntry = panel.entries.find((entry) => entry.key === key);
        panel.enterEntry(rootEntry);

        const valueEntry = panel.entries.find((entry) => entry.key === "value");
        panel.toggleEntryFavorite(valueEntry);

        const favoritePaths = panel.favoritePaths.map((path) => path.slice());

        panel.showFavoritesOnly = true;
        await panel.$nextTick();
        panel.pagination.page = 1;
        panel.pagination.itemsPerPage = 50;
        const favoriteRows = panel.pagedEntries.map((row) => row.pathText);

        panel.showFavoritesOnly = false;
        panel.navigateTo([key]);
        const valueEntryAgain = panel.entries.find(
          (entry) => entry.key === "value",
        );
        panel.onValueInput(valueEntryAgain, "9");
        const afterChange = window[key].value;

        panel.undoLastChange();
        const afterUndo = window[key].value;
        const undoStackLength = panel.undoStack.length;

        return {
          favoritePaths,
          favoriteRows,
          afterChange,
          afterUndo,
          undoStackLength,
        };
      } finally {
        panel.showFavoritesOnly = false;
        panel.favoritePaths = [];
        delete window[key];
        panel.navigateTo([]);
        panel.reloadRootGlobals(true);
      }
    });

    assert.deepEqual(result.favoritePaths, [
      ["__cheatTestFavoriteAndUndo", "value"],
    ]);
    assert.deepEqual(result.favoriteRows, ["__cheatTestFavoriteAndUndo.value"]);
    assert.equal(result.afterChange, 9);
    assert.equal(result.afterUndo, 1, "撤销没有恢复旧值");
    assert.equal(result.undoStackLength, 0);
  });

  test("物品面板：锁定数量后持续写回，解除锁定后不再干预", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      await api.openPanel("item-setting-panel", "ItemSettingPanel");

      const tab = await api.waitFor(
        () => api.findComponent("ItemTableTab")?.proxy,
        5000,
        50,
      );
      await api.waitFor(() => tab.tableItems.length > 0, 5000, 50);

      const row = tab.tableItems.find(
        (entry) =>
          entry._item &&
          entry._item.id > 0 &&
          $gameParty.numItems(entry._item) < 95,
      );

      if (!row) {
        throw new Error("道具面板没有找到可锁定的道具");
      }

      const item = row._item;
      const originalAmount = $gameParty.numItems(item);
      const originalLocked = !!row.lockEnabled;

      try {
        tab.toggleItemLock(row);
        const lockedAmount = $gameParty.numItems(item);

        $gameParty.gainItem(item, 5);
        const changedAmount = $gameParty.numItems(item);

        await new Promise((resolve) => setTimeout(resolve, 1300));
        const restoredAmount = $gameParty.numItems(item);

        tab.toggleItemLock(row);
        const unlocked = !row.lockEnabled;

        return {
          originalAmount,
          lockedAmount,
          changedAmount,
          restoredAmount,
          unlocked,
        };
      } finally {
        if (row.lockEnabled) {
          tab.toggleItemLock(row);
        }

        if (originalLocked !== !!row.lockEnabled) {
          tab.toggleItemLock(row);
        }

        const currentAmount = $gameParty.numItems(item);
        $gameParty.gainItem(item, originalAmount - currentAmount);
        tab.initializeVariables();
      }
    });

    assert.equal(
      result.lockedAmount,
      result.originalAmount,
      "锁定值不是当前持有数量",
    );
    assert.equal(
      result.changedAmount,
      result.originalAmount + 5,
      "测试没有成功改变道具数量",
    );
    assert.equal(
      result.restoredAmount,
      result.originalAmount,
      "锁定没有把数量写回",
    );
    assert.equal(result.unlocked, true, "再次点击没有解除锁定");
  });

  test("地图事件工具：读取 / 切换独立开关并列出公共事件", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("map-event-panel", "MapEventPanel");

      await api.waitFor(() => panel.currentMapId > 0, 10000, 100);

      panel.updateMapEvents();
      panel.refreshEventRows();
      panel.initializeEventTools();

      const eventOptions = panel.eventOptions.map((option) => option.id);
      const eventId = panel.eventTools.selectedEventId;
      const originalA = panel.eventTools.selfSwitches.A;
      const selectedRow = panel.eventTools.rows.find(
        (row) => Number(row.id) === Number(eventId),
      );

      try {
        panel.onSelfSwitchChange("A", !originalA);
        const changed = panel.eventTools.selfSwitches.A;

        panel.onSelfSwitchChange("A", originalA);
        const restored = panel.eventTools.selfSwitches.A;

        return {
          eventOptions,
          eventId,
          originalA,
          changed,
          restored,
          commonEventCount: panel.commonEventOptions.length,
          rowCount: panel.eventTools.rows.length,
          hasSelectedRow: !!selectedRow,
          pageCount: selectedRow ? selectedRow.pageCount : 0,
          hasConditions: selectedRow
            ? Array.isArray(selectedRow.conditions)
            : false,
        };
      } finally {
        panel.onSelfSwitchChange("A", originalA);
      }
    });

    assert.ok(result.eventOptions.length > 0, "当前地图没有事件");
    assert.ok(result.eventId > 0, "事件工具没有选中事件");
    assert.equal(result.changed, !result.originalA, "独立开关没有切换");
    assert.equal(result.restored, result.originalA, "独立开关没有恢复");
    assert.ok(result.commonEventCount > 0, "没有读取到公共事件");
    assert.ok(result.rowCount > 0, "事件浏览器没有构建事件行");
    assert.equal(result.hasSelectedRow, true, "事件浏览器缺少选中事件");
    assert.ok(result.pageCount > 0, "选中事件没有页面数据");
    assert.equal(result.hasConditions, true, "选中事件缺少条件数组");
  });

  test("游戏统计面板：读取并写回步数 / 游玩时长", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("game-system-panel", "GameSystemPanel");

      await api.waitFor(() => panel.ready, 10000, 100);

      const originalSteps = $gameParty._steps;
      const originalPlaytime = $gameSystem.playtime();

      try {
        panel.steps = originalSteps + 1;
        panel.onStepsChange();
        const changedSteps = $gameParty._steps;

        panel.playtimeSeconds = originalPlaytime + 1;
        panel.onPlaytimeChange();
        const changedPlaytime = $gameSystem.playtime();

        return {
          ready: panel.ready,
          mapId: panel.mapId,
          gameMapId: $gameMap.mapId(),
          partySize: panel.partySize,
          gamePartySize: $gameParty.members().length,
          originalSteps,
          changedSteps,
          originalPlaytime,
          changedPlaytime,
        };
      } finally {
        panel.steps = originalSteps;
        panel.onStepsChange();
        panel.playtimeSeconds = originalPlaytime;
        panel.onPlaytimeChange();
        panel.initializeVariables();
      }
    });

    assert.equal(result.ready, true);
    assert.equal(result.mapId, result.gameMapId);
    assert.equal(result.partySize, result.gamePartySize);
    assert.equal(result.changedSteps, result.originalSteps + 1);
    assert.equal(result.changedPlaytime, result.originalPlaytime + 1);
  });

  test("实用工具：清除屏幕效果并设置计时器", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("utility-panel", "UtilityPanel");

      $gameScreen.startFlash([255, 0, 0, 255], 60);
      panel.initializeVariables();
      const flashBefore = panel.effects.flash;

      panel.clearAllEffects();
      panel.initializeVariables();
      const flashAfter = panel.effects.flash;

      $gameTimer.start(600);
      panel.initializeVariables();
      const timerBefore = panel.timer.seconds;

      panel.timerInput = 5;
      panel.timerRunning = false;
      panel.applyTimer();
      const timerAfter = panel.timer.seconds;
      const workingAfter = $gameTimer.isWorking();

      panel.stopTimer();
      panel.initializeVariables();

      return { flashBefore, flashAfter, timerBefore, timerAfter, workingAfter };
    });

    assert.equal(result.flashBefore, true);
    assert.equal(result.flashAfter, false);
    assert.equal(result.timerBefore, 10);
    assert.equal(result.timerAfter, 5);
    assert.equal(result.workingAfter, false);
  });

  test("游戏选项：修改开关 / 音量并写回 ConfigManager", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel(
        "game-options-panel",
        "GameOptionsPanel",
      );

      const original = {
        alwaysDash: ConfigManager.alwaysDash,
        commandRemember: ConfigManager.commandRemember,
        bgmVolume: ConfigManager.bgmVolume,
      };

      try {
        panel.alwaysDash = true;
        panel.onBooleanChange("alwaysDash", true);
        const alwaysDash = ConfigManager.alwaysDash;

        panel.commandRemember = true;
        panel.onBooleanChange("commandRemember", true);
        const commandRemember = ConfigManager.commandRemember;

        panel.volumes.bgmVolume = 42;
        panel.onVolumeEnd("bgmVolume");
        const bgmVolume = ConfigManager.bgmVolume;
        const clamped = panel.volumes.bgmVolume;

        panel.initializeVariables();

        return {
          available: panel.available,
          alwaysDash,
          commandRemember,
          bgmVolume,
          clamped,
          refreshedBgm: panel.volumes.bgmVolume,
        };
      } finally {
        ConfigManager.alwaysDash = original.alwaysDash;
        ConfigManager.commandRemember = original.commandRemember;
        ConfigManager.bgmVolume = original.bgmVolume;
        ConfigManager.save();
      }
    });

    assert.equal(result.available, true);
    assert.equal(result.alwaysDash, true);
    assert.equal(result.commandRemember, true);
    assert.equal(result.bgmVolume, 42);
    assert.equal(result.clamped, 42);
    assert.equal(result.refreshedBgm, 42);
  });

  test("游戏选项：切回面板时刷新真实游戏插件选项", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const main = api.main();
      const standardKeys = new Set([
        "alwaysDash",
        "commandRemember",
        "touchUI",
        "bgmVolume",
        "bgsVolume",
        "meVolume",
        "seVolume",
      ]);
      const primitiveKeys = () =>
        Object.keys(ConfigManager).filter((key) => {
          if (!/^[A-Za-z_$][\w$]*$/.test(key) || key.startsWith("_")) {
            return false;
          }
          if (key.startsWith("$") || standardKeys.has(key)) {
            return false;
          }
          const value = ConfigManager[key];
          return (
            typeof value === "boolean" ||
            (typeof value === "number" && Number.isFinite(value)) ||
            (typeof value === "string" && value.length <= 256)
          );
        });
      const originalDash = !!ConfigManager.alwaysDash;
      const panel = await api.openPanel(
        "game-options-panel",
        "GameOptionsPanel",
      );
      const expectedKeys = primitiveKeys();
      const discovered = panel.discoveredOptions.map((option) => option.key);

      try {
        main.openCheatModal("general-panel");
        await new Promise((resolve) => setTimeout(resolve, 0));
        ConfigManager.alwaysDash = !originalDash;
        main.openCheatModal("game-options-panel");

        const refreshed = await api.waitFor(
          () => {
            const current = api.panel("GameOptionsPanel");
            return current && current.alwaysDash === !originalDash
              ? current
              : null;
          },
          5000,
          50,
        );

        return {
          expectedKeys,
          discovered,
          refreshed: !!refreshed,
          dash: refreshed ? refreshed.alwaysDash : null,
          expectedDash: !originalDash,
        };
      } finally {
        ConfigManager.alwaysDash = originalDash;
        if (typeof ConfigManager.save === "function") {
          ConfigManager.save();
        }
        panel.initializeVariables();
      }
    });

    assert.deepEqual(
      result.discovered.slice().sort(),
      result.expectedKeys.slice().sort(),
      "真实游戏 ConfigManager 的插件选项没有被完整发现",
    );
    assert.equal(result.refreshed, true, "切回游戏选项面板后没有刷新配置");
    assert.equal(result.dash, result.expectedDash);
  });

  test("外观：不透明度 / 明暗主题 / 强调色即时生效", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("appearance-panel", "AppearancePanel");
      const appElement = document.querySelector(".v-application");

      try {
        panel.onOpacityEnd(40);
        const opacity = getComputedStyle(document.documentElement)
          .getPropertyValue("--cheat-window-opacity")
          .trim();

        panel.onThemeChange(false);
        await panel.$nextTick();
        await new Promise((resolve) => setTimeout(resolve, 0));

        const lightTheme = !!appElement?.classList.contains("v-theme--light");

        panel.setAccent("#4caf50");
        await panel.$nextTick();
        await new Promise((resolve) => setTimeout(resolve, 0));

        const primary = getComputedStyle(appElement)
          .getPropertyValue("--v-theme-primary")
          .trim();

        return {
          opacity,
          lightTheme,
          primary,
          accent: panel.accent,
          opacityPercent: panel.opacityPercent,
        };
      } finally {
        panel.reset();
        await panel.$nextTick();
      }
    });

    assert.equal(result.opacity, "0.4");
    assert.equal(result.opacityPercent, 40);
    assert.equal(result.lightTheme, true);
    assert.equal(result.accent, "#4caf50");
    assert.match(result.primary, /76,\s*175,\s*80/);
  });

  test("独立窗口：standalone.html 加载并代理游戏全局", async () => {
    const result = await page.evaluate(async () => {
      const waitFor = (check, timeout = 20000, interval = 100) =>
        new Promise((resolve, reject) => {
          const started = Date.now();
          const tick = () => {
            let value;

            try {
              value = check();
            } catch (error) {
              value = null;
            }

            if (value) {
              resolve(value);
              return;
            }

            if (Date.now() - started > timeout) {
              reject(new Error("独立窗口加载超时"));
              return;
            }

            setTimeout(tick, interval);
          };

          tick();
        });

      const win = window.open(
        "cheat/standalone.html",
        "cheat-popout-e2e",
        "width=640,height=520",
      );

      try {
        if (!win) {
          throw new Error("window.open 返回空");
        }

        await waitFor(() => win.window && win.window.__CHEAT_STANDALONE__);
        const child = win.window;

        await waitFor(() => child.document.querySelector(".cheat-window"));

        const card = child.document
          .querySelector(".cheat-window")
          .getBoundingClientRect();

        return {
          standalone: child.__CHEAT_STANDALONE__ === true,
          openerWorks: child.opener === window,
          playerShared: child.$gamePlayer === window.$gamePlayer,
          systemShared: child.$gameSystem === window.$gameSystem,
          hasWindow: !!card,
          fullSize:
            Math.abs(card.width - child.innerWidth) <= 2 &&
            Math.abs(card.height - child.innerHeight) <= 2,
          inner: [child.innerWidth, child.innerHeight],
          card: [card.width, card.height],
        };
      } finally {
        try {
          win.close();
        } catch (error) {
          // 窗口已经关闭
        }
      }
    });

    assert.equal(result.standalone, true);
    assert.equal(result.openerWorks, true);
    assert.equal(result.playerShared, true);
    assert.equal(result.systemShared, true);
    assert.equal(result.hasWindow, true);
    assert.equal(
      result.fullSize,
      true,
      `独立窗口里的作弊菜单没有铺满：窗口 ${result.inner}，卡片 ${result.card}`,
    );
  });

  test("独立窗口：启动时同步无敌 / 一击必杀 / 随机遇敌 / 鼠标传送", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const bridge = window.__CHEAT_ENGINE_BRIDGE__;

      if (!bridge) {
        throw new Error("引擎桥未安装");
      }

      const actorId = $gameParty.members()[0].actorId();
      let win = null;

      try {
        bridge.call("godModeOn", actorId);
        bridge.call("setOneHitKill", true);
        bridge.call("setDisableRandomEncounter", true);
        bridge.call("setMouseTeleport", true);

        const provided = bridge.call("getEngineState");

        win = window.open(
          "cheat/standalone.html",
          "cheat-popout-e2e-state",
          "width=640,height=520",
        );

        if (!win) {
          throw new Error("window.open 返回空");
        }

        const state = await api.waitFor(
          () => win.window && win.window.__CHEAT_ENGINE_STATE__,
          20000,
          100,
        );

        if (!state) {
          throw new Error("子窗口没有同步运行时功能状态");
        }

        return { actorId, provided, state };
      } finally {
        bridge.call("godModeOff", actorId);
        bridge.call("setOneHitKill", false);
        bridge.call("setDisableRandomEncounter", false);
        bridge.call("setMouseTeleport", false);

        try {
          if (win && !win.closed) {
            win.close();
          }
        } catch (error) {
          // 窗口已经关闭
        }
      }
    });

    assert.deepEqual(result.provided.godModeActorIds, [result.actorId]);
    assert.deepEqual(result.state.godModeActorIds, [result.actorId]);
    assert.equal(result.state.oneHitKill, true);
    assert.equal(result.state.disableRandomEncounter, true);
    assert.equal(result.state.mouseTeleport, true);
  });

  test("独立窗口：关闭后游戏仍能正常存档 / 读档", async () => {
    const result = await page.evaluate(async () => {
      const base = document.baseURI;
      const { SceneCheat } = await import(
        new URL("cheat/init/setup.js", base).href
      );
      const { SaveBackupCheat: Backups } = await import(
        new URL("cheat/init/setup.js", base).href
      );
      const api = window.__cheatTest;
      const fs = require("fs");
      const slot = api.findFreeSlots(1)[0];
      const originalGold = $gameParty.gold();
      let win = null;

      if (!slot) {
        throw new Error("没有空闲存档槽用于测试");
      }

      try {
        win = window.open(
          "cheat/standalone.html",
          "cheat-popout-e2e-close",
          "width=640,height=520",
        );

        if (!win) {
          throw new Error("window.open 返回空");
        }

        const ready = await api.waitFor(
          () =>
            win.window &&
            win.window.__CHEAT_STANDALONE__ &&
            win.window.document.querySelector(".cheat-window"),
          20000,
          100,
        );

        if (!ready) {
          throw new Error("独立窗口加载超时");
        }

        win.close();
        const closed = await api.waitFor(() => win.closed, 5000, 50);

        if (!closed) {
          throw new Error("独立窗口没有关闭");
        }

        $gameParty._gold = 777;
        await SceneCheat.quickSave(slot);
        await api.waitSave(slot, 15000);

        $gameParty._gold = 1;
        const loaded = await SceneCheat.quickLoad(slot);
        await api.waitFor(() => $gameParty.gold() === 777, 15000, 100);

        return { loaded, gold: $gameParty.gold(), slot };
      } finally {
        $gameParty._gold = originalGold;

        try {
          if (win && !win.closed) {
            win.close();
          }
        } catch (error) {
          // 窗口已经关闭
        }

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

        // 读档完成后等待地图场景与 $dataMap 真正就绪，避免后续用例在
        // 场景过渡 / 地图重载的中间状态里操作。
        await api.settleMapScene(15000);
      }
    });

    assert.equal(result.loaded, true, "关闭独立窗口后快速读档失败");
    assert.equal(result.gold, 777, "关闭独立窗口后读档没有恢复存档金币");
  });

  test("鼠标点击传送：点击画布后角色移动到目标格", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("general-panel", "GeneralPanel");

      const canvas =
        document.getElementById("gameCanvas") ||
        document.querySelector("canvas");

      if (!canvas) {
        throw new Error("找不到游戏画布");
      }

      const original = { x: $gamePlayer.x, y: $gamePlayer.y };
      const rect = canvas.getBoundingClientRect();

      // MZ 会把小于屏幕的地图居中，画布边缘可能落在负坐标区域。
      // 扫一遍画布，挑一个能换算到地图内、且与当前位置不同的点。
      const pickTarget = () => {
        for (const fx of [0.5, 0.25, 0.75, 0.1, 0.9]) {
          for (const fy of [0.75, 0.5, 0.9, 0.25, 0.1]) {
            const clientX = rect.left + rect.width * fx;
            const clientY = rect.top + rect.height * fy;
            const mapX = Number(
              $gameMap.canvasToMapX(Graphics.pageToCanvasX(clientX)),
            );
            const mapY = Number(
              $gameMap.canvasToMapY(Graphics.pageToCanvasY(clientY)),
            );

            if (
              !Number.isInteger(mapX) ||
              !Number.isInteger(mapY) ||
              mapX < 0 ||
              mapY < 0 ||
              mapX >= $gameMap.width() ||
              mapY >= $gameMap.height() ||
              (mapX === original.x && mapY === original.y)
            ) {
              continue;
            }

            return { clientX, clientY, mapX, mapY };
          }
        }

        return null;
      };

      const target = pickTarget();

      if (!target) {
        throw new Error("画布上没有可点击的地图格");
      }

      try {
        panel.mouseTeleport = true;
        panel.onMouseTeleportChange();

        const event = new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: target.clientX,
          clientY: target.clientY,
        });

        canvas.dispatchEvent(event);

        return {
          enabled: panel.mouseTeleport,
          prevented: event.defaultPrevented,
          original,
          target: { x: target.mapX, y: target.mapY },
          moved: { x: $gamePlayer.x, y: $gamePlayer.y },
        };
      } finally {
        panel.mouseTeleport = false;
        panel.onMouseTeleportChange();
        $gamePlayer.setPosition(original.x, original.y);
      }
    });

    assert.equal(result.enabled, true);
    assert.equal(result.prevented, true);
    assert.deepEqual(result.moved, result.target);
    assert.notDeepEqual(
      [result.moved.x, result.moved.y],
      [result.original.x, result.original.y],
    );
  });
}
