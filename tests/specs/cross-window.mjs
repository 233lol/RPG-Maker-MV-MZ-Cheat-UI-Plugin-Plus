import assert from "node:assert/strict";

// 独立窗口关闭后的跨 realm 回归，以及两个窗口交替修改设置的同步。
// 这些用例会切换地图 / 新游戏，放在测试列表靠后执行。
export function registerCrossWindow({ test, page }) {
  test("独立窗口：关闭后新游戏 / 切地图仍沿用游戏窗口的钩子", async () => {
    const result = await page.evaluate(async () => {
      const base = document.baseURI;
      const api = window.__cheatTest;
      const { BattleCheat } = await import(
        new URL("cheat/init/setup.js", base).href
      );

      const original = {
        mapId: $gameMap.mapId(),
        x: $gamePlayer.x,
        y: $gamePlayer.y,
        disableRandomEncounter: BattleCheat.isDisableRandomEncounter(),
      };
      const hooksBefore = {
        setupNewGame: DataManager.setupNewGame,
        extractSaveContents: DataManager.extractSaveContents,
        onMapLoaded: Scene_Map.prototype.onMapLoaded,
      };
      const reasons = [];
      const onGameDataChanged = (event) => {
        const reason = event?.detail?.reason;

        if (reason) {
          reasons.push(String(reason));
        }
      };

      window.addEventListener("cheat:game-data-changed", onGameDataChanged);

      // 无头测试不依赖场景转场（图片素材缺失会让 Scene 一直未 ready）：
      // 直接加载目标地图数据并推进 Game_Player，随后调用真实的 Scene_Map
      // 钩子来触发 map-loaded，验证包装函数仍在游戏窗口 realm 里。
      const loadMap = async (mapId) => {
        const previous = $dataMap;
        const originalUpdateMain = SceneManager.updateMain;
        // loadMapData 会先把 $dataMap 置空再异步读取；旧 Scene_Map 若在
        // 这期间推进就会访问 null 地图。直接调用时暂停帧更新，读完恢复。
        SceneManager.updateMain = function () {};
        try {
          DataManager.loadMapData(mapId);

          return !!(await api.waitFor(
            () =>
              DataManager.isMapLoaded() && $dataMap && $dataMap !== previous,
            10000,
            50,
          ));
        } finally {
          SceneManager.updateMain = originalUpdateMain;
        }
      };

      let win = null;

      try {
        win = window.open(
          "cheat/standalone.html",
          "cheat-popout-e2e-hooks",
          "width=640,height=520",
        );

        if (!win) {
          throw new Error("window.open 返回空");
        }

        const ready = await api.waitFor(
          () =>
            win.window &&
            win.window.__CHEAT_STANDALONE__ === true &&
            !!win.window.document.querySelector(".cheat-window"),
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

        // 子窗口绝不能把本 realm 的包装函数装到游戏窗口的引擎对象上。
        const hooksAfter = {
          setupNewGame: DataManager.setupNewGame,
          extractSaveContents: DataManager.extractSaveContents,
          onMapLoaded: Scene_Map.prototype.onMapLoaded,
        };

        DataManager.setupNewGame();
        const newGameNotified = await api.waitFor(
          () => reasons.includes("new-game"),
          5000,
          50,
        );

        BattleCheat.setDisableRandomEncounter(true);
        const encounterDisabled = $gamePlayer.canEncounter() === false;

        const targetMap = $dataMapInfos.find(
          (info) => info && info.id > 0 && info.id !== original.mapId,
        );

        if (!targetMap) {
          throw new Error("测试游戏没有第二张地图，无法验证切地图");
        }

        reasons.length = 0;
        $gamePlayer.reserveTransfer(targetMap.id, 0, 0, 2, 0);
        const dataLoaded = await loadMap(targetMap.id);
        $gamePlayer.performTransfer();
        Scene_Map.prototype.onMapLoaded.call({
          _transfer: false,
          createDisplayObjects() {},
        });

        const mapLoaded = await api.waitFor(
          () =>
            reasons.includes("map-loaded") && $gameMap.mapId() === targetMap.id,
          5000,
          50,
        );
        const encounterAfterMap = $gamePlayer.canEncounter() === false;

        return {
          hooksSame:
            hooksBefore.setupNewGame === hooksAfter.setupNewGame &&
            hooksBefore.extractSaveContents ===
              hooksAfter.extractSaveContents &&
            hooksBefore.onMapLoaded === hooksAfter.onMapLoaded,
          newGameNotified: !!newGameNotified,
          encounterDisabled,
          dataLoaded,
          mapLoaded: !!mapLoaded,
          targetMapId: targetMap.id,
          currentMapId: $gameMap.mapId(),
          encounterAfterMap,
        };
      } finally {
        window.removeEventListener(
          "cheat:game-data-changed",
          onGameDataChanged,
        );
        BattleCheat.setDisableRandomEncounter(original.disableRandomEncounter);

        try {
          if (win && !win.closed) {
            win.close();
          }
        } catch (error) {
          // 窗口已经关闭
        }

        if ($gameMap.mapId() !== original.mapId) {
          $gamePlayer.reserveTransfer(
            original.mapId,
            original.x,
            original.y,
            2,
            0,
          );

          if (await loadMap(original.mapId)) {
            $gamePlayer.performTransfer();
          }
        }
      }
    });

    assert.equal(
      result.hooksSame,
      true,
      "独立窗口把子 realm 的钩子装到了游戏窗口上",
    );
    assert.equal(result.newGameNotified, true, "新游戏没有触发数据刷新事件");
    assert.equal(
      result.encounterDisabled,
      true,
      "新游戏后的玩家实例没有套用禁止随机遇敌",
    );
    assert.equal(result.dataLoaded, true, "目标地图数据没有在 10 秒内加载");
    assert.equal(result.mapLoaded, true, "切换地图没有触发 map-loaded 事件");
    assert.equal(result.currentMapId, result.targetMapId, "地图没有真正切换");
    assert.equal(
      result.encounterAfterMap,
      true,
      "切地图后禁止随机遇敌状态丢失",
    );
  });

  test("独立窗口：两个窗口交替修改快捷键 / 锁定 / 小地图", async () => {
    const result = await page.evaluate(async () => {
      const base = document.baseURI;
      const api = window.__cheatTest;
      const { GLOBAL_SHORTCUT, Key, LockService } = await import(
        new URL("cheat/init/setup.js", base).href
      );

      function findInWindow(win, name) {
        const root = win.document.getElementById("app")?._vnode;
        const seen = new Set();

        function walk(node, depth) {
          if (
            !node ||
            typeof node !== "object" ||
            depth > 100 ||
            seen.has(node)
          ) {
            return null;
          }

          seen.add(node);

          if (node.component) {
            const instance = node.component;

            if (instance.type && instance.type.name === name) {
              const proxy = instance.proxy;
              const el = proxy && proxy.$el;
              const detached =
                el && el.nodeType === 1 && el.isConnected === false;

              if (!detached) {
                return instance;
              }
            }

            const found = walk(instance.subTree, depth + 1);
            if (found) return found;
          }

          if (Array.isArray(node.children)) {
            for (const child of node.children) {
              const found = walk(child, depth + 1);
              if (found) return found;
            }
          }

          if (node.suspense?.activeBranch) {
            const found = walk(node.suspense.activeBranch, depth + 1);
            if (found) return found;
          }

          return null;
        }

        return walk(root, 0);
      }

      async function openChildPanel(win, navName, componentName) {
        const main = findInWindow(win, "MainComponent")?.proxy;

        if (!main) {
          throw new Error("独立窗口 MainComponent 尚未挂载");
        }

        main.openCheatModal(navName);
        await new Promise((resolve) => setTimeout(resolve, 0));

        const panel = await api.waitFor(
          () => findInWindow(win, componentName)?.proxy,
          10000,
          50,
        );

        if (!panel) {
          throw new Error(`独立窗口没有挂载 ${componentName}`);
        }

        return panel;
      }

      const originalShortcut = GLOBAL_SHORTCUT.getShortcut("toggleNoClip");
      const originalMinimap = {
        ...(api.panel("MapEventPanel")?.minimap ?? {}),
      };
      let child = null;
      let childShortcut = null;
      let childSwitch = null;
      let childMap = null;
      let switchItem = null;
      let originalSwitch = null;
      let variableId = 1;
      let originalVariable = null;

      try {
        child = window.open(
          "cheat/standalone.html",
          "cheat-popout-e2e-settings",
          "width=640,height=520",
        );

        if (!child) {
          throw new Error("window.open 返回空");
        }

        const ready = await api.waitFor(
          () =>
            child.window &&
            child.window.__CHEAT_STANDALONE__ === true &&
            !!child.window.document.querySelector(".cheat-window"),
          20000,
          100,
        );

        if (!ready) {
          throw new Error("独立窗口加载超时");
        }

        // 子窗口有自己的模块实例；通过 setup.js 再导出拿到同一份实例。
        child.eval(`(async () => {
          try {
            const url = ${JSON.stringify(new URL("cheat/init/setup.js", base).href)};
            const modules = await import(url);
            window.__crossTestModules = {
              GLOBAL_SHORTCUT: modules.GLOBAL_SHORTCUT,
              Key: modules.Key,
              LockService: modules.LockService,
            };
            window.__crossTestReady = true;
          } catch (error) {
            window.__crossTestError = String(error);
            window.__crossTestReady = true;
          }
        })()`);

        const modulesReady = await api.waitFor(
          () => child.__crossTestReady,
          10000,
          50,
        );

        if (!modulesReady) {
          throw new Error("独立窗口模块没有加载完成");
        }

        if (child.__crossTestError) {
          throw new Error(child.__crossTestError);
        }

        const childModules = child.__crossTestModules;

        // 1) 子窗口改快捷键 → 游戏窗口运行时和磁盘都应更新。
        childShortcut = await openChildPanel(
          child,
          "shortcut-panel",
          "ShortcutPanel",
        );
        await api.waitFor(() => childShortcut.shortcuts.length > 0, 5000, 50);

        const childShortcutItem = childShortcut.shortcuts.find(
          (entry) => entry.id === "toggleNoClip",
        );
        childShortcut.onShortcutChange(
          childModules.Key.fromString("alt q"),
          childShortcutItem,
        );

        const gameSawShortcut = await api.waitFor(
          () =>
            GLOBAL_SHORTCUT.getShortcut("toggleNoClip").asString() === "alt q",
          5000,
          50,
        );

        // 2) 游戏窗口改快捷键 → 子窗口实例重新读盘。
        GLOBAL_SHORTCUT.setShortcut("toggleNoClip", Key.fromString("alt w"));

        const childSawShortcut = await api.waitFor(
          () =>
            childModules.GLOBAL_SHORTCUT.getShortcut(
              "toggleNoClip",
            ).asString() === "alt w",
          5000,
          50,
        );

        // 3) 子窗口锁定开关 → 游戏窗口锁定服务生效并写回游戏数据。
        childSwitch = await openChildPanel(
          child,
          "switch-setting-panel",
          "SwitchSettingPanel",
        );
        await api.waitFor(() => childSwitch.tableItems.length > 0, 5000, 50);

        switchItem = childSwitch.tableItems.find(
          (item) => item.id > 0 && !item.lockEnabled,
        );

        if (!switchItem) {
          throw new Error("没有找到可锁定的开关");
        }

        originalSwitch = !!$gameSwitches.value(switchItem.id);
        childSwitch.toggleItemLock(switchItem);
        const lockedValue = childSwitch.tableItems.find(
          (item) => item.id === switchItem.id,
        )?.lockValue;

        $gameSwitches.setValue(switchItem.id, !lockedValue);
        const gameSwitchRestored = await api.waitFor(
          () => !!$gameSwitches.value(switchItem.id) === !!lockedValue,
          5000,
          100,
        );

        const gameSawLock = await api.waitFor(
          () => {
            const locks = LockService.getSwitchLocks();
            return !!locks[switchItem.id]?.lockEnabled;
          },
          5000,
          50,
        );

        // 4) 游戏窗口改变量锁定 → 子窗口锁定服务重新加载。
        variableId = $dataSystem.variables.findIndex(
          (name, id) => id > 0 && typeof name === "string" && name.length > 0,
        );

        if (variableId <= 0) {
          variableId = 1;
        }

        originalVariable = $gameVariables.value(variableId);
        LockService.setVariableLocks({
          [variableId]: { lockEnabled: true, lockValue: 4242 },
        });

        const childSawLock = await api.waitFor(
          () => {
            const locks = childModules.LockService.getVariableLocks();
            return locks[variableId]?.lockValue === 4242;
          },
          5000,
          50,
        );

        // 5) 子窗口开启小地图 → 游戏窗口出现覆盖层；游戏窗口关闭后同步回去。
        const gameMap = await api.openPanel("map-event-panel", "MapEventPanel");
        originalMinimap.enabled = !!gameMap.minimap.enabled;
        originalMinimap.corner = gameMap.minimap.corner;
        originalMinimap.width = gameMap.minimap.width;
        originalMinimap.height = gameMap.minimap.height;
        originalMinimap.opacity = gameMap.minimap.opacity;
        originalMinimap.showMarkers = gameMap.minimap.showMarkers;
        originalMinimap.mode = gameMap.minimap.mode;

        gameMap.saveMinimap({ enabled: false });
        await api.waitFor(
          () => !document.querySelector(".cheat-minimap"),
          5000,
          50,
        );

        childMap = await openChildPanel(
          child,
          "map-event-panel",
          "MapEventPanel",
        );
        childMap.saveMinimap({
          enabled: true,
          corner: "top-left",
          width: 180,
          height: 120,
          opacity: 0.7,
          mode: "full",
        });

        const gameMinimapOpened = await api.waitFor(
          () => document.querySelector(".cheat-minimap"),
          8000,
          50,
        );

        gameMap.saveMinimap({ enabled: false });

        const childMinimapClosed = await api.waitFor(
          () => childMap.minimap && childMap.minimap.enabled === false,
          5000,
          50,
        );
        const gameMinimapClosed = await api.waitFor(
          () => !document.querySelector(".cheat-minimap"),
          5000,
          50,
        );

        return {
          gameSawShortcut: !!gameSawShortcut,
          childSawShortcut: !!childSawShortcut,
          switchId: switchItem.id,
          gameSwitchRestored: !!gameSwitchRestored,
          gameSawLock: !!gameSawLock,
          variableId,
          childSawLock: !!childSawLock,
          gameMinimapOpened: !!gameMinimapOpened,
          childMinimapClosed: !!childMinimapClosed,
          gameMinimapClosed: !!gameMinimapClosed,
        };
      } finally {
        try {
          if (child && !child.closed) {
            child.close();
          }
        } catch (error) {
          // 窗口已经关闭
        }

        GLOBAL_SHORTCUT.setShortcut("toggleNoClip", originalShortcut);
        GLOBAL_SHORTCUT.writeShortcutSettings();
        LockService.setSwitchLocks({});
        LockService.setVariableLocks({});

        const gameMap = api.panel("MapEventPanel");

        if (gameMap && originalMinimap.corner) {
          gameMap.saveMinimap(originalMinimap);
        } else if (gameMap) {
          gameMap.saveMinimap({ enabled: false });
        }

        if (switchItem && originalSwitch !== null) {
          $gameSwitches.setValue(switchItem.id, originalSwitch);
        }

        if (originalVariable !== null) {
          $gameVariables.setValue(variableId, originalVariable);
        }

        if (!api.main()?.show) {
          api.main()?.openCheatModal("general-panel");
        }
      }
    });

    assert.equal(
      result.gameSawShortcut,
      true,
      "子窗口修改快捷键后游戏窗口没有生效",
    );
    assert.equal(
      result.childSawShortcut,
      true,
      "游戏窗口修改快捷键后独立窗口没有同步",
    );
    assert.ok(result.switchId > 0);
    assert.equal(
      result.gameSwitchRestored,
      true,
      "子窗口锁定的开关没有在游戏窗口持续写回",
    );
    assert.equal(
      result.gameSawLock,
      true,
      "子窗口修改的锁定表没有同步到游戏窗口",
    );
    assert.equal(
      result.childSawLock,
      true,
      "游戏窗口修改变量锁定后独立窗口没有重新加载",
    );
    assert.equal(
      result.gameMinimapOpened,
      true,
      "子窗口开启小地图后游戏窗口没有显示覆盖层",
    );
    assert.equal(
      result.childMinimapClosed,
      true,
      "游戏窗口关闭小地图后独立窗口没有同步",
    );
    assert.equal(
      result.gameMinimapClosed,
      true,
      "游戏窗口关闭小地图后覆盖层仍然存在",
    );
  });
}
