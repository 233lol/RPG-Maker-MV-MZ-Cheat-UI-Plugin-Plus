import assert from "node:assert/strict";

// 针对真实 MV / MZ 游戏的新功能回归：
// 便携设置、功能搜索、监视浮层 / 监视联动、小地图拖拽、真实行走图 / 保存点图层、
// 地图角色联动，以及敌群主动战斗与增援。
//
// 所有会写入设置或改变游戏状态的步骤都在 finally / 测试末尾恢复。
export function registerNewFeatures({ test, page }) {
  test("便携设置：导入预览后应用外观 / 快捷键 / 游戏选项", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const fs = require("fs");
      const { getCheatSettingsPath } = await import(
        new URL("cheat/init/setup.js", document.baseURI).href
      );

      const readJson = (name) => {
        try {
          return JSON.parse(
            fs.readFileSync(getCheatSettingsPath(name), "utf8"),
          );
        } catch (error) {
          return {};
        }
      };
      const readAppearance = () => {
        const raw = readJson("appearance.json");
        const data = raw.data;

        if (typeof data === "string") {
          try {
            return JSON.parse(data);
          } catch (error) {
            return undefined;
          }
        }

        return data;
      };
      const appearanceBefore = readAppearance() || {
        opacity: 0.9,
        theme: "dark",
        accent: "#2196f3",
        gameFont: false,
        sidebarVisible: true,
        themeStyle: "current",
      };
      const shortcutsBefore = readJson("shortcuts.json");
      const alwaysDashBefore = !!ConfigManager.alwaysDash;
      const appearanceModule = await import(
        new URL("cheat/js/Appearance.js", document.baseURI).href
      );
      const currentAppearance = appearanceModule.getAppearance();
      const panel = await api.openPanel(
        "game-options-panel",
        "GameOptionsPanel",
      );

      const originalProfile = {
        kind: "rpg-maker-cheat-settings",
        version: 1,
        createdAt: new Date().toISOString(),
        appearance: appearanceBefore,
        shortcuts: shortcutsBefore,
        gameOptions: {
          alwaysDash: { kind: "boolean", value: alwaysDashBefore },
        },
      };
      const changedProfile = JSON.parse(JSON.stringify(originalProfile));
      changedProfile.appearance.opacity = 0.66;
      changedProfile.appearance.theme = "light";
      changedProfile.appearance.accent = "#4caf50";
      changedProfile.gameOptions.alwaysDash.value = !alwaysDashBefore;
      changedProfile.shortcuts.toggleMinimap = {
        ...(changedProfile.shortcuts.toggleMinimap || {}),
        shortcut: "alt shift n",
      };

      const loadProfile = async (profile) => {
        const file = new File(
          [JSON.stringify(profile)],
          "cheat-settings-profile.json",
          { type: "application/json" },
        );

        await panel.onPortableFileChange({
          target: { files: [file], value: "" },
        });
      };

      try {
        await loadProfile(changedProfile);
        await panel.$nextTick();

        const preview = {
          appearance: panel.portablePreview.appearance.length,
          shortcuts: panel.portablePreview.shortcuts.length,
          gameOptions: panel.portablePreview.gameOptions.length,
          labels: panel.portablePreview.appearance.map((row) => row.label),
        };
        const profileAppearance = panel.portableProfile?.appearance || null;

        panel.applyPortableSettings();
        await api.waitFor(() => readAppearance()?.opacity === 0.66, 5000, 50);

        return {
          preview,
          profileAppearance,
          currentAppearance,
          warnings: panel.portableWarnings,
          errors: panel.portableErrors,
          appearance: readAppearance(),
          shortcut: readJson("shortcuts.json").toggleMinimap?.shortcut || "",
          alwaysDash: !!ConfigManager.alwaysDash,
          alwaysDashBefore,
        };
      } finally {
        await loadProfile(originalProfile);
        await panel.$nextTick();
        panel.applyPortableSettings();
        ConfigManager.alwaysDash = alwaysDashBefore;

        if (typeof ConfigManager.save === "function") {
          ConfigManager.save();
        }
      }
    });

    assert.ok(
      result.preview.appearance > 0,
      `导入预览没有列出外观变更: ${JSON.stringify({
        warnings: result.warnings,
        errors: result.errors,
        profile: result.profileAppearance,
        current: result.currentAppearance,
      })}`,
    );
    assert.ok(
      result.preview.shortcuts > 0,
      `导入预览没有列出快捷键变更: ${JSON.stringify({
        warnings: result.warnings,
        errors: result.errors,
        profile: result.profileAppearance,
        current: result.currentAppearance,
      })}`,
    );
    assert.ok(result.preview.gameOptions > 0, "导入预览没有列出游戏选项变更");
    assert.ok(result.preview.labels.length > 0, "外观预览缺少可读的字段名");
    assert.equal(result.appearance.opacity, 0.66, "外观不透明度没有应用");
    assert.equal(result.appearance.theme, "light", "明暗主题没有应用");
    assert.equal(result.shortcut, "alt shift n", "快捷键没有应用");
    assert.equal(
      result.alwaysDash,
      !result.alwaysDashBefore,
      "游戏选项没有应用",
    );
  });

  test("功能搜索：Ctrl+P 目录可按关键词跳转面板", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const main = api.main();

      main.openFeatureFinder();
      const finder = await api.waitFor(
        () => api.panel("FeatureFinder"),
        5000,
        50,
      );

      if (!finder) {
        throw new Error("功能搜索组件没有挂载");
      }

      await api.waitFor(() => finder.modelValue === true, 3000, 50);
      finder.search = "";
      await finder.$nextTick();
      const allIds = finder.results.map((entry) => entry.id);

      finder.search = "opacity";
      await finder.$nextTick();

      const ids = finder.results.map((entry) => entry.id);
      const target = finder.results.find(
        (entry) => entry.id === "setting-opacity",
      );

      if (target) {
        finder.choose(target);
      }

      const jumped = await api.waitFor(
        () =>
          main.currentComponentName === "appearance-panel" &&
          main.featureFinderOpen === false,
        5000,
        50,
      );

      return {
        ids,
        allIds,
        hasShortcut: allIds.includes("shortcut:toggleCheatModal"),
        hasPanel: allIds.includes("panel:appearance-panel"),
        jumped: !!jumped,
      };
    });

    assert.ok(result.ids.includes("setting-opacity"), "没有找到外观不透明度");
    assert.equal(result.hasPanel, true, "目录里没有外观面板");
    assert.equal(result.hasShortcut, true, "目录里没有快捷键条目");
    assert.equal(result.jumped, true, "选择结果后没有跳转到外观面板");
  });

  test("监视浮层：关闭作弊窗口后显示监视值并随游戏变化", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const main = api.main();
      const panel = await api.openPanel("watcher-panel", "WatcherPanel");

      await api.waitFor(() => panel.rows !== undefined, 5000, 50);

      const existing = new Set(
        panel.rows.map((row) => `${row.type}:${row.id}`),
      );
      const switches = $dataSystem.switches || [];
      let switchId = 0;

      for (let id = 1; id < switches.length; id++) {
        if (switches[id] && !existing.has(`switch:${id}`)) {
          switchId = id;
          break;
        }
      }

      if (!switchId) {
        throw new Error("测试游戏没有可添加的开关");
      }

      switchId = switchId || 1;
      const originalValue = !!$gameSwitches.value(switchId);
      const originalOverlay = { ...panel.overlay };
      const beforeRows = panel.rows.length;

      try {
        $gameSwitches.setValue(switchId, true);
        panel.typeToAdd = "switch";
        panel.idToAdd = String(switchId);
        panel.addWatch();
        panel.onOverlayChange("enabled", true);
        panel.onOverlayChange("opacity", 0.55);

        main.closeCheatModal();

        const overlay = await api.waitFor(
          () => api.panel("WatcherOverlay"),
          5000,
          50,
        );

        if (!overlay) {
          throw new Error("监视浮层组件没有挂载");
        }

        const visible = await api.waitFor(
          () => overlay.visible && overlay.rows.length > 0,
          5000,
          50,
        );
        const valueBefore = overlay.rows.find(
          (row) => row.type === "switch" && row.id === switchId,
        )?.valueText;

        $gameSwitches.setValue(switchId, false);
        await api.waitFor(
          () => {
            const row = overlay.rows.find(
              (item) => item.type === "switch" && item.id === switchId,
            );
            return row && row.valueText !== valueBefore;
          },
          5000,
          50,
        );
        const valueAfter = overlay.rows.find(
          (row) => row.type === "switch" && row.id === switchId,
        )?.valueText;
        const domVisible = !!document.querySelector(".cheat-watcher-overlay");

        main.openCheatModal("watcher-panel");
        const hiddenWhileModal = await api.waitFor(
          () => overlay.visible === false,
          3000,
          50,
        );
        main.closeCheatModal();

        return {
          added: panel.rows.length === beforeRows + 1,
          visible: !!visible,
          opacity: overlay.settings.opacity,
          valueBefore,
          valueAfter,
          changed: valueBefore !== valueAfter,
          hiddenWhileModal: !!hiddenWhileModal,
          dom: domVisible,
        };
      } finally {
        panel.onOverlayChange("enabled", originalOverlay.enabled);
        panel.onOverlayChange("opacity", originalOverlay.opacity);
        $gameSwitches.setValue(switchId, originalValue);
        panel.refresh();

        const row = panel.rows.find(
          (item) => item.type === "switch" && item.id === switchId,
        );

        if (row) {
          panel.removeWatch(row);
        }

        main.closeCheatModal();
      }
    });

    assert.equal(result.added, true, "没有成功加入监视项");
    assert.equal(result.visible, true, "监视浮层不可见");
    assert.equal(result.opacity, 0.55, "浮层不透明度没有应用");
    assert.equal(result.changed, true, "开关变化后浮层值没有刷新");
    assert.equal(result.hiddenWhileModal, true, "作弊窗口打开时浮层没有隐藏");
    assert.equal(result.dom, true, "没有渲染出监视浮层 DOM");
  });

  test("监视联动：开关面板一键监视并跳回来源", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const main = api.main();
      const switches = $dataSystem.switches || [];
      let switchId = 0;

      for (let id = 1; id < switches.length; id++) {
        if (switches[id] && !/^\s*$/.test(switches[id])) {
          switchId = id;
          break;
        }
      }

      if (!switchId) {
        throw new Error("测试游戏没有可添加的开关");
      }

      const switchPanel = await api.openPanel(
        "switch-setting-panel",
        "SwitchSettingPanel",
      );
      await api.waitFor(() => switchPanel.tableItems.length > 0, 5000, 50);
      const initiallyWatched = switchPanel.isWatched("switch", switchId);

      try {
        if (!initiallyWatched) {
          switchPanel.toggleWatch("switch", switchId);
        }

        const watched = switchPanel.isWatched("switch", switchId);

        main.openCheatModal("watcher-panel");
        const watcher = await api.waitFor(
          () => api.panel("WatcherPanel"),
          5000,
          50,
        );

        if (!watcher) {
          throw new Error("监视面板没有挂载");
        }

        const found = await api.waitFor(
          () =>
            watcher.rows.some(
              (row) => row.type === "switch" && row.id === switchId,
            ),
          5000,
          50,
        );
        const row = watcher.rows.find(
          (item) => item.type === "switch" && item.id === switchId,
        );

        watcher.openSource(row);

        const source = await api.waitFor(
          () => api.panel("SwitchSettingPanel"),
          5000,
          50,
        );
        const highlighted = await api.waitFor(
          () => source && source.highlightId === switchId,
          3000,
          50,
        );

        return {
          watched,
          found: !!found,
          sourcePanel: main.currentComponentName,
          highlighted: !!highlighted,
        };
      } finally {
        if (!initiallyWatched && switchPanel.isWatched("switch", switchId)) {
          switchPanel.toggleWatch("switch", switchId);
        }
      }
    });

    assert.equal(result.watched, true, "开关面板没有加入监视");
    assert.equal(result.found, true, "监视面板没有显示开关");
    assert.equal(
      result.sourcePanel,
      "switch-setting-panel",
      "没有跳回开关面板",
    );
    assert.equal(result.highlighted, true, "来源面板没有高亮目标行");
  });

  test("小地图：移动模式、键盘微调、拖拽与重置位置", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("map-event-panel", "MapEventPanel");

      await api.waitFor(
        () => panel.currentMapId > 0 && !!panel.mapData,
        10000,
        100,
      );

      const original = { ...panel.minimap };

      try {
        panel.saveMinimap({
          enabled: true,
          moveMode: true,
          corner: "top-left",
          x: null,
          y: null,
        });

        const overlay = await api.waitFor(
          () => api.panel("MinimapOverlay"),
          5000,
          50,
        );

        if (!overlay) {
          throw new Error("小地图覆盖层没有挂载");
        }

        await api.waitFor(() => overlay.settings.enabled, 5000, 50);
        const bar = await api.waitFor(
          () => document.querySelector(".cheat-minimap__bar"),
          5000,
          50,
        );

        if (!bar) {
          throw new Error("移动模式下没有显示拖拽把手");
        }

        overlay.onHandleKey({ key: "ArrowRight", preventDefault() {} });
        await api.waitFor(() => Number(panel.minimap.x) > 0, 3000, 50);
        const keyboardX = Number(overlay.settings.x);
        const styleLeft = overlay.containerStyle.left;

        const rect = bar.getBoundingClientRect();
        const dragStartX = Number(overlay.settings.x) || 0;
        bar.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: rect.left + 8,
            clientY: rect.top + 8,
          }),
        );
        window.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            clientX: rect.left + 48,
            clientY: rect.top + 28,
          }),
        );
        window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));

        await api.waitFor(
          () => Number(overlay.settings.x) > dragStartX,
          3000,
          50,
        );
        const draggedX = Number(overlay.settings.x);

        panel.resetMinimapPosition();
        await api.waitFor(
          () => panel.minimap.x == null && panel.minimap.y == null,
          3000,
          50,
        );

        return {
          keyboardX,
          styleLeft,
          draggedX,
          reset: panel.minimap.x == null && panel.minimap.y == null,
        };
      } finally {
        panel.saveMinimap(original);
      }
    });

    assert.ok(result.keyboardX > 0, "方向键没有移动小地图");
    assert.equal(
      result.styleLeft,
      `${result.keyboardX}px`,
      "小地图样式没有使用保存的位置",
    );
    assert.ok(result.draggedX > result.keyboardX, "拖拽没有更新小地图位置");
    assert.equal(result.reset, true, "重置位置没有清空坐标");
  });

  test("地图表现：真实行走图与保存点图层开关", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const fs = require("fs");
      const { getCheatSettingsPath } = await import(
        new URL("cheat/init/setup.js", document.baseURI).href
      );
      const characters = await import(
        new URL("cheat/js/map/MapCharacters.js", document.baseURI).href
      );
      const markersModule = await import(
        new URL("cheat/js/map/MapMarkers.js", document.baseURI).href
      );
      const panel = await api.openPanel("map-event-panel", "MapEventPanel");

      await api.waitFor(
        () => panel.currentMapId > 0 && !!panel.mapData,
        10000,
        100,
      );
      panel.updateMapEvents();
      await panel.$nextTick();

      const readLayers = () => {
        try {
          const raw = JSON.parse(
            fs.readFileSync(getCheatSettingsPath("map-layers.json"), "utf8"),
          ).data;

          return typeof raw === "string" ? JSON.parse(raw) : raw || {};
        } catch (error) {
          return {};
        }
      };
      const layersFilePath = getCheatSettingsPath("map-layers.json");
      const layersRaw = () => {
        try {
          return fs.readFileSync(layersFilePath, "utf8");
        } catch (error) {
          return "";
        }
      };
      const original = { ...panel.mapLayers };
      const marker = panel.markerRows.find((row) => row.characterName);
      let sprite = null;

      try {
        if (marker) {
          sprite = await api.waitFor(
            () => characters.characterSprite(window, marker),
            5000,
            100,
          );
        }

        panel.onLayerToggle("sprites", false);
        const spritesOff = panel.mapLayers.sprites === false;
        const spritesFileOff = readLayers().sprites === false;

        const savedVisibleBefore = markersModule.markerVisible(
          { kind: "saved" },
          panel.mapLayers,
          true,
        );
        panel.onLayerToggle("savedPoints", false);
        const savedVisibleAfter = markersModule.markerVisible(
          { kind: "saved" },
          panel.mapLayers,
          true,
        );
        const savedFileOff = readLayers().savedPoints === false;

        return {
          marker: marker
            ? {
                name: marker.name,
                characterName: marker.characterName,
                direction: marker.direction,
                pattern: marker.pattern,
              }
            : null,
          sprite: sprite
            ? { sx: sprite.sx, sy: sprite.sy, sw: sprite.sw, sh: sprite.sh }
            : null,
          spritesOff,
          spritesFileOff,
          layersFilePath,
          layersRaw: layersRaw(),
          savedVisibleBefore,
          savedVisibleAfter,
          savedFileOff,
        };
      } finally {
        panel.onLayerToggle("sprites", original.sprites !== false);
        panel.onLayerToggle("savedPoints", original.savedPoints !== false);
      }
    });

    assert.equal(result.spritesOff, true, "真实行走图图层没有关闭");
    assert.equal(
      result.spritesFileOff,
      true,
      `真实行走图设置没有写入磁盘: ${result.layersFilePath} ${result.layersRaw}`,
    );
    assert.equal(result.savedVisibleBefore, true, "保存点默认应可见");
    assert.equal(result.savedVisibleAfter, false, "保存点图层没有隐藏标记");
    assert.equal(result.savedFileOff, true, "保存点图层设置没有写入磁盘");

    if (result.marker) {
      assert.ok(result.sprite, "有行走图的事件没有读到角色帧");
      assert.ok(result.sprite.sw > 0 && result.sprite.sh > 0, "角色帧尺寸异常");
    }
  });

  test("地图角色联动：队伍角色与非队伍角色都进入角色面板", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("map-event-panel", "MapEventPanel");

      await api.waitFor(
        () => panel.currentMapId > 0 && !!panel.mapData,
        10000,
        100,
      );
      panel.updateMapEvents();
      await panel.$nextTick();

      const leader = $gameParty.leader();
      const partyMembers = $gameParty.members();
      const partyId = partyMembers[0] ? partyMembers[0].actorId() : 0;
      const leaderId = leader ? leader.actorId() : partyId;
      const actorMarker = panel.markerRows.find(
        (row) => row.actorId === leaderId,
      );
      const targetId = leaderId || partyId;

      let editor = null;
      let editorSelected = false;
      let viaMarker = false;

      if (targetId) {
        if (actorMarker) {
          panel.selectedMarker = actorMarker;
          panel.openSelectedActor();
          viaMarker = true;
        } else {
          // 部分测试地图上角色标记被隐藏 / 透明，直接走同一入口验证面板联动。
          panel.openActorById(targetId);
        }

        editor = await api.waitFor(
          () => api.panel("StatsSettingPanel"),
          5000,
          50,
        );
        editorSelected = !!(
          editor &&
          (await api.waitFor(() => editor.selectedTab === targetId, 5000, 50))
        );
      }

      const partyIds = new Set(
        $gameParty.members().map((actor) => actor.actorId()),
      );
      const outsider = ($dataActors || []).find(
        (actor) => actor && actor.id > 0 && !partyIds.has(actor.id),
      );
      let outsiderSelected = false;
      let outsiderScope = "";
      let outsiderSelectedId = 0;

      if (outsider) {
        panel.openActorById(outsider.id);
        const outsiderEditor = await api.waitFor(
          () => {
            const candidate = api.panel("StatsSettingPanel");
            return candidate && candidate.scope === "all" ? candidate : null;
          },
          5000,
          50,
        );
        outsiderScope = outsiderEditor?.scope || "";

        if (outsiderEditor) {
          outsiderSelected = !!(await api.waitFor(
            () => outsiderEditor.selectedTab === outsider.id,
            5000,
            50,
          ));
          outsiderSelectedId = outsiderEditor.selectedTab || 0;
        }
      }

      return {
        hasMarker: !!actorMarker,
        viaMarker,
        partyId: targetId,
        leaderId,
        editorSelected,
        outsiderId: outsider ? outsider.id : 0,
        outsiderSelected,
        outsiderScope,
        outsiderSelectedId,
      };
    });

    assert.equal(result.editorSelected, true, "没有在属性编辑器中选中该角色");
    if (result.outsiderId) {
      assert.equal(result.outsiderScope, "all", "非队伍角色没有打开全角色面板");
      assert.equal(
        result.outsiderSelected,
        true,
        "非队伍角色没有在角色面板中选中",
      );
      assert.equal(
        result.outsiderSelectedId,
        result.outsiderId,
        "打开的角色不匹配",
      );
    }
  });

  test("敌群战斗：发起敌群战斗并召唤增援后中止回到地图", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const troops = await import(
        new URL("cheat/js/battle/EncounterTools.js", document.baseURI).href
      );
      const panel = await api.openPanel("troop-panel", "TroopPanel");

      await api.waitFor(
        () => panel.troops.length > 0 && panel.enemyOptions.length > 0,
        10000,
        100,
      );

      const ready = await api.waitFor(
        () => {
          if ($gameMap?._interpreter?.isRunning?.()) {
            $gameMap._interpreter.clear();
          }

          for (const event of $gameMap?.events?.() || []) {
            if (event._starting) {
              event._starting = false;
            }
          }

          if ($gameMessage?.isBusy?.()) {
            $gameMessage.clear();
          }

          const scene = SceneManager._scene;

          if (scene?._waitCount) {
            scene._waitCount = 0;
          }

          if (scene?._encounterEffectDuration) {
            scene._encounterEffectDuration = 0;
          }

          if (scene?._fadeDuration) {
            scene._fadeDuration = 0;
          }

          if (scene?._messageWindow?.isClosing?.()) {
            scene._messageWindow.close();
          }

          panel.refresh();
          return panel.blockReason === "" && !scene?.isBusy?.();
        },
        8000,
        100,
      );

      if (!ready) {
        throw new Error(`当前状态不能发起战斗: ${panel.blockReason}`);
      }

      const troop = panel.troops.find(
        (row) =>
          row.members.length > 0 && row.members.some((m) => m.enemyId > 0),
      );

      if (!troop) {
        throw new Error("测试游戏没有可用的敌群");
      }

      let battleStarted = false;
      let pumpError = null;
      const outcome = {
        troop: troop.name,
        members: troop.members.length,
        enemyId: 0,
        reinforcedFrom: 0,
        reinforcedTo: 0,
      };
      // 无头窗口在长时间测试后可能被 Chromium 降频，rAF 不再推进场景切换。
      // 这里手动泵一次 SceneManager，避免把“测试窗口被节流”误判成启动失败。
      const pumpScene = () => {
        try {
          if (SceneManager._nextScene) {
            SceneManager.changeScene();
          }

          // 测试游戏的 Actor1 脸图缺失，ImageManager.isReady() 会一直为
          // false，SceneManager 因此不会自动 start 战斗场景。无头测试直接
          // 调用 start() 推进流程（真实游戏素材完整时不会走到这里）。
          const scene = SceneManager._scene;

          if (
            scene &&
            scene.constructor?.name === "Scene_Battle" &&
            !SceneManager._sceneStarted &&
            typeof scene.start === "function"
          ) {
            try {
              scene.start();
              SceneManager._sceneStarted = true;
            } catch (error) {
              // 下一帧继续尝试 / 由外部超时报告
              pumpError = String(
                error && error.message ? error.message : error,
              );
            }
          }

          // 前面的消息测试可能留下 $gameMessage 忙碌状态，战斗 start 阶段会
          // 一直等它结束。无头测试直接清空，真实游戏不会出现这个残留。
          if (BattleManager._phase === "start" && $gameMessage.isBusy?.()) {
            $gameMessage.clear();
          }

          SceneManager.updateMain();
        } catch (error) {
          // 场景切换过程中允许单帧异常，由下一次循环继续
        }
      };

      try {
        for (const event of $gameMap?.events?.() || []) {
          if (event._starting) {
            event._starting = false;
          }
        }

        if ($gameMap?._interpreter?.isRunning?.()) {
          $gameMap._interpreter.clear();
        }

        const startResult = troops.startTroopBattle(window, troop.id);
        outcome.startReason = startResult.reason;

        if (!startResult.ok) {
          throw new Error(`发起战斗失败: ${startResult.reason}`);
        }

        api.main()?.closeCheatModal();
        battleStarted = !!(await api.waitFor(
          () => {
            pumpScene();
            return SceneManager._scene?.constructor?.name === "Scene_Battle";
          },
          15000,
          50,
        ));

        if (!battleStarted) {
          const scene = SceneManager._scene;
          const detail = {
            scene: scene?.constructor?.name || "",
            next: SceneManager._nextScene?.constructor?.name || "",
            phase: BattleManager._phase,
            troopId: $gameTroop?._troopId,
            result: startResult.reason,
            busy: scene?.isBusy?.(),
            waitCount: scene?._waitCount,
            fade: scene?._fadeDuration,
            encounter: scene?._encounterEffectDuration,
            messageClosing: scene?._messageWindow?.isClosing?.(),
            messageOpen: scene?._messageWindow?.openness,
            sceneStarted: SceneManager._sceneStarted,
          };
          throw new Error(
            `发起战斗后没有进入 Scene_Battle: ${JSON.stringify(detail)}`,
          );
        }

        await api.waitFor(
          () => {
            pumpScene();
            return (
              BattleManager._phase === "input" ||
              BattleManager._phase === "turn"
            );
          },
          10000,
          50,
        );

        panel.refresh();
        const canReinforce = await api.waitFor(
          () => panel.canReinforceNow,
          5000,
          100,
        );

        if (!canReinforce) {
          const battle = SceneManager._scene;
          throw new Error(
            `战斗中没有进入可召唤增援的阶段: ${JSON.stringify({
              phase: BattleManager._phase,
              started: SceneManager._sceneStarted,
              scene: battle?.constructor?.name || "",
              battlePhase: battle?._phase,
              fade: battle?._fadeDuration,
              messageBusy: $gameMessage?.isBusy?.(),
              pumpError,
            })}`,
          );
        }

        panel.reinforceEnemyId = panel.enemyOptions[0].id;
        outcome.enemyId = panel.reinforceEnemyId;
        outcome.reinforcedFrom = $gameTroop.members().length;
        const reinforceResult = troops.reinforceEnemy(
          window,
          panel.reinforceEnemyId,
        );
        outcome.reinforceReason = reinforceResult.reason;

        const reinforced = await api.waitFor(
          () => {
            pumpScene();
            return $gameTroop.members().length === outcome.reinforcedFrom + 1;
          },
          5000,
          50,
        );

        outcome.reinforcedTo = $gameTroop.members().length;
        outcome.reinforced = !!reinforced;
        return outcome;
      } finally {
        if (
          battleStarted &&
          SceneManager._scene?.constructor?.name === "Scene_Battle"
        ) {
          try {
            BattleManager.processAbort();
          } catch (error) {
            // 部分阶段不允许 abort 时直接切回地图
          }

          const back = await api.waitFor(
            () => {
              pumpScene();
              return SceneManager._scene?.constructor?.name === "Scene_Map";
            },
            15000,
            50,
          );

          if (!back) {
            SceneManager.goto(Scene_Map);
            await api.waitFor(
              () => {
                pumpScene();
                return SceneManager._scene?.constructor?.name === "Scene_Map";
              },
              15000,
              50,
            );
          }

          // 等回到地图后的新 Scene_Map 完成地图加载与窗口初始化，
          // 避免后续读档 / 传送用例在未初始化的场景上调用 stop()。
          await api.settleMapScene(15000);
        }
      }
    });

    assert.ok(result.members > 0, "选择的敌群没有成员");
    assert.equal(
      result.reinforced,
      true,
      `增援后敌群成员数没有增加: ${result.reinforceReason}`,
    );
    assert.equal(
      result.reinforcedTo,
      result.reinforcedFrom + 1,
      "增援数量不正确",
    );
  });
}
