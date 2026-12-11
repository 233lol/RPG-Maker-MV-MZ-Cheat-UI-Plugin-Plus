import assert from "node:assert/strict";

// 地图事件面板是唯一允许在作弊窗口打开时继续操作游戏的页面，
// 这里验证它真正把地图画出来、并且点击坐标能换算成正确的格子。
export function registerMapEvent({ test, page }) {
  test("地图事件面板：渲染画布、限制视图、点击传送与设置持久化", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("map-event-panel", "MapEventPanel");

      const ready = await api.waitFor(
        () =>
          panel.currentMapId === $gameMap.mapId() &&
          !!panel.mapData &&
          !!panel.$refs.mapCanvas,
        10000,
        100,
      );

      if (!ready) {
        throw new Error("地图事件面板没有在 10 秒内加载地图数据");
      }

      const storage = panel.getSettingsStorage();
      const oldLimitedView = panel.limitedView;
      const oldReadInterval = panel.readInterval;
      const oldViewMode = panel.viewMode;
      const oldPosition = { x: $gamePlayer.x, y: $gamePlayer.y };

      try {
        // 1. 用雷达视图固定渲染一次，检查画布尺寸 / 视口记录 / 像素输出
        panel.viewMode = "radar";
        panel.limitedView = true;
        panel.isCanvasVisible = true;
        panel.needsRedraw = true;
        panel.updateCanvasSize();
        panel.renderMap();

        const canvas = panel.$refs.mapCanvas;
        const view = panel.renderedView;

        if (!view) {
          throw new Error("雷达视图没有记录渲染视口");
        }

        const ctx = canvas.getContext("2d");
        const sampleWidth = Math.min(canvas.width, 16);
        const sampleHeight = Math.min(canvas.height, 16);
        const pixels = ctx.getImageData(0, 0, sampleWidth, sampleHeight).data;
        let opaquePixels = 0;

        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i] > 0) opaquePixels++;
        }

        // 2. 点击视口内的格子，确认角色被传送到对应地图坐标
        const targetX = Math.min(
          panel.mapData.width - 1,
          view.startX + (panel.mapData.width > 1 ? 1 : 0),
        );
        const targetY = Math.min(
          panel.mapData.height - 1,
          view.startY + (panel.mapData.height > 1 ? 1 : 0),
        );
        const rect = canvas.getBoundingClientRect();
        const half = Math.floor(view.cellSize / 2);

        $gamePlayer.setPosition(oldPosition.x, oldPosition.y);
        panel.onCanvasClick({
          clientX: rect.left + (targetX - view.startX) * view.cellSize + half,
          clientY: rect.top + (targetY - view.startY) * view.cellSize + half,
        });
        const afterClick = { x: $gamePlayer.x, y: $gamePlayer.y };

        // 3. 画布外的点击不能移动角色（保留上一步的位置做对比）
        panel.onCanvasClick({
          clientX: rect.left - 1000 * view.cellSize,
          clientY: rect.top - 1000 * view.cellSize,
        });
        const afterOutOfBoundsClick = {
          x: $gamePlayer.x,
          y: $gamePlayer.y,
        };

        // 4. 切换限制视图 / 修改读取间隔，设置应写回 map-event.json
        panel.limitedView = !oldLimitedView;
        // Vue 的 watch 默认异步刷新，等一个任务再读磁盘设置
        await new Promise((resolve) => setTimeout(resolve, 0));
        const limitedViewSaved = storage.getItem("mapEventPanel_limitedView");

        panel.readInterval = 42;
        panel.onReadIntervalChange();
        const readIntervalValue = panel.readInterval;
        const readIntervalSaved = storage.getItem("mapEventPanel_readInterval");

        return {
          mapId: panel.currentMapId,
          gameMapId: $gameMap.mapId(),
          mapWidth: panel.mapData.width,
          mapHeight: panel.mapData.height,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          expectedCanvasWidth: panel.canvasWidth,
          expectedCanvasHeight: panel.canvasHeight,
          view: {
            limitedView: view.limitedView,
            startX: view.startX,
            startY: view.startY,
            cellSize: view.cellSize,
          },
          opaquePixels,
          target: { x: targetX, y: targetY },
          afterClick,
          afterOutOfBoundsClick,
          limitedViewSaved,
          limitedViewValue: panel.limitedView,
          readIntervalValue,
          readIntervalSaved,
          eventCounts: {
            all: panel.mapEvents.length,
            regular: panel.regularEvents.length,
            enemies: panel.enemies.length,
            treasure: panel.treasureBoxes.length,
          },
        };
      } finally {
        panel.viewMode = oldViewMode;
        panel.limitedView = oldLimitedView;
        // 等 watcher 把恢复后的值写回设置文件
        await new Promise((resolve) => setTimeout(resolve, 0));
        panel.readInterval = oldReadInterval;
        panel.onReadIntervalChange();
        $gamePlayer.setPosition(oldPosition.x, oldPosition.y);
        $gamePlayer.center(oldPosition.x, oldPosition.y);
      }
    });

    assert.equal(result.mapId, result.gameMapId, "面板地图 ID 没有同步");
    assert.ok(result.mapWidth > 0 && result.mapHeight > 0, "地图尺寸异常");

    assert.ok(result.view, "渲染后没有记录视口");
    assert.equal(result.view.limitedView, true, "默认应使用限制视图");
    assert.equal(
      result.canvasWidth,
      result.expectedCanvasWidth,
      "画布宽度与面板计算不一致",
    );
    assert.equal(
      result.canvasHeight,
      result.expectedCanvasHeight,
      "画布高度与面板计算不一致",
    );
    assert.ok(result.opaquePixels > 0, "画布没有被真正绘制（像素全透明）");

    assert.deepEqual(
      result.afterClick,
      result.target,
      "点击地图格没有把角色传送到对应坐标",
    );
    assert.deepEqual(
      result.afterOutOfBoundsClick,
      result.afterClick,
      "越界点击仍然移动了角色",
    );

    assert.equal(
      result.limitedViewSaved,
      JSON.stringify(result.limitedViewValue),
      "限制视图设置没有写入 map-event.json",
    );
    assert.equal(result.readIntervalValue, 100, "读取间隔没有收敛到 100ms");
    assert.equal(
      result.readIntervalSaved,
      JSON.stringify(result.readIntervalValue),
      "读取间隔没有写入 map-event.json",
    );

    const { all, regular, enemies, treasure } = result.eventCounts;
    assert.equal(
      regular + enemies + treasure,
      all,
      "事件分类结果之和应等于事件总数",
    );
  });

  test("地图事件面板：真实视图、小地图覆盖层与独立地图窗口", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const panel = await api.openPanel("map-event-panel", "MapEventPanel");

      const ready = await api.waitFor(
        () =>
          panel.currentMapId === $gameMap.mapId() &&
          !!panel.mapData &&
          !!panel.$refs.mapCanvas,
        10000,
        100,
      );

      if (!ready) {
        throw new Error("地图事件面板没有在 10 秒内加载地图数据");
      }

      const originalViewMode = panel.viewMode;
      const originalCanvasSize = panel.canvasSize;
      const originalMinimap = { ...panel.minimap };
      const originalPosition = { x: $gamePlayer.x, y: $gamePlayer.y };
      let childWindow = null;
      const outcome = {};

      try {
        // 真实视图：绘制地图素材并允许点击选中格子。
        panel.viewMode = "realistic";
        panel.canvasSize = 600;
        panel.updateCanvasSize();
        panel.renderMap();
        await panel.$nextTick();

        const canvas = panel.$refs.mapCanvas;
        const ctx = canvas.getContext("2d");
        const sampleX = Math.max(0, Math.floor(canvas.width / 2) - 8);
        const sampleY = Math.max(0, Math.floor(canvas.height / 2) - 8);
        const sampleOpaque = () => {
          const sample = ctx.getImageData(sampleX, sampleY, 16, 16).data;
          let count = 0;

          for (let index = 3; index < sample.length; index += 4) {
            if (sample[index] > 0) count += 1;
          }

          return count;
        };
        let opaque = sampleOpaque();

        // 地图素材由 ImageManager 异步加载；等第一帧真正画出像素后再断言。
        if (opaque === 0) {
          await api.waitFor(
            () => {
              panel.renderMap();
              opaque = sampleOpaque();
              return opaque > 0;
            },
            5000,
            100,
          );
        }

        outcome.realistic = {
          supported: !!panel.renderedRealistic && !!panel._realisticView,
          hasView: !!panel._realisticView,
          opaque,
        };

        if (outcome.realistic.supported) {
          const rect = canvas.getBoundingClientRect();
          let clicked = null;

          for (const fx of [0.5, 0.25, 0.75, 0.1, 0.9]) {
            for (const fy of [0.5, 0.25, 0.75, 0.1, 0.9]) {
              const event = {
                clientX: rect.left + rect.width * fx,
                clientY: rect.top + rect.height * fy,
              };

              panel.onRealisticCanvasClick(event);
              await panel.$nextTick();

              if (panel.selectedMarker) {
                clicked = {
                  fx,
                  fy,
                  marker: {
                    kind: panel.selectedMarker.kind,
                    x: panel.selectedMarker.x,
                    y: panel.selectedMarker.y,
                  },
                };
                break;
              }
            }

            if (clicked) break;
          }

          outcome.realisticClick = clicked;

          if (panel.selectedMarker) {
            panel.teleportSelectedMarker();
            outcome.teleport = {
              x: $gamePlayer.x,
              y: $gamePlayer.y,
              markerX: Math.floor(panel.selectedMarker.x),
              markerY: Math.floor(panel.selectedMarker.y),
            };
            $gamePlayer.setPosition(originalPosition.x, originalPosition.y);
          }
        }

        // 小地图：打开后应出现固定尺寸的覆盖层，并跟随设置重新定位。
        panel.saveMinimap({
          enabled: true,
          corner: "top-left",
          width: 180,
          height: 120,
          opacity: 0.7,
          mode: "full",
        });

        const overlay = await api.waitFor(
          () => document.querySelector(".cheat-minimap"),
          5000,
          50,
        );

        if (!overlay) {
          throw new Error("小地图没有出现");
        }

        await new Promise((resolve) => setTimeout(resolve, 500));

        const miniCanvas = overlay.querySelector("canvas");
        const style = overlay.getAttribute("style") || "";
        const miniSampleX = miniCanvas
          ? Math.max(0, Math.floor(miniCanvas.width / 2) - 8)
          : 0;
        const miniSampleY = miniCanvas
          ? Math.max(0, Math.floor(miniCanvas.height / 2) - 8)
          : 0;
        const countMiniOpaque = () => {
          if (!miniCanvas) return 0;

          const data = miniCanvas
            .getContext("2d")
            .getImageData(miniSampleX, miniSampleY, 16, 16).data;
          let count = 0;

          for (let index = 3; index < data.length; index += 4) {
            if (data[index] > 0) count += 1;
          }

          return count;
        };
        let miniOpaque = countMiniOpaque();

        if (miniOpaque === 0) {
          await api.waitFor(
            () => {
              miniOpaque = countMiniOpaque();
              return miniOpaque > 0;
            },
            3000,
            100,
          );
        }

        outcome.minimap = {
          width: miniCanvas?.width,
          height: miniCanvas?.height,
          style,
          opaque: miniOpaque,
        };

        panel.saveMinimap({ enabled: false });
        outcome.minimapClosed = !!(await api.waitFor(
          () => !document.querySelector(".cheat-minimap"),
          5000,
          50,
        ));

        // 独立地图窗口：只保留地图事件面板，并代理游戏全局对象。
        if (panel.popoutSupported) {
          panel.openPopout();
          childWindow = window.open("", "cheat-map-window");
          const mapWindowFlag = await api.waitFor(
            () => childWindow && childWindow.__CHEAT_MAP_WINDOW__,
            15000,
            100,
          );
          const childRoot = await api.waitFor(
            () =>
              childWindow?.document?.querySelector(".map-window-root .v-card"),
            15000,
            100,
          );

          outcome.popout = {
            supported: true,
            flag: mapWindowFlag === true,
            root: !!childRoot,
            mapShared: childWindow?.$gameMap === window.$gameMap,
            playerShared: childWindow?.$gamePlayer === window.$gamePlayer,
            error: childWindow?.__CHEAT_MAP_WINDOW_ERROR__ || null,
          };
        } else {
          outcome.popout = { supported: false };
        }

        return outcome;
      } finally {
        if (childWindow) {
          try {
            childWindow.close();
          } catch (error) {
            // 子窗口已经关闭
          }
        }

        panel.viewMode = originalViewMode;
        panel.canvasSize = originalCanvasSize;
        panel.saveMinimap(originalMinimap);
        $gamePlayer.setPosition(originalPosition.x, originalPosition.y);
        $gamePlayer.center(originalPosition.x, originalPosition.y);

        if (!document.querySelector("#cheat-modal")) {
          api.main()?.openCheatModal("general-panel");
        }
      }
    });

    assert.equal(result.realistic.supported, true, "真实视图没有渲染地图素材");
    assert.ok(result.realistic.opaque > 0, "真实视图画布没有像素输出");
    assert.ok(result.realisticClick, "真实视图点击没有选中地图格");
    assert.equal(
      result.teleport?.x,
      result.teleport?.markerX,
      "真实视图点击后角色没有传送到选中格",
    );
    assert.equal(result.teleport?.y, result.teleport?.markerY);

    assert.equal(result.minimap.width, 180, "小地图宽度不正确");
    assert.equal(result.minimap.height, 120, "小地图高度不正确");
    assert.match(result.minimap.style, /180px/, "小地图没有应用宽度");
    assert.match(result.minimap.style, /120px/, "小地图没有应用高度");
    assert.match(result.minimap.style, /0\.7/, "小地图没有应用透明度");
    assert.match(
      result.minimap.style,
      /top:\s*8px/,
      "小地图没有应用左上角定位",
    );
    assert.ok(result.minimap.opaque > 0, "小地图画布没有像素输出");
    assert.equal(result.minimapClosed, true, "关闭后小地图仍然显示");

    assert.equal(result.popout.supported, true, "NW.js 环境应支持独立地图窗口");
    assert.equal(result.popout.flag, true, "独立地图窗口没有设置标记");
    assert.equal(result.popout.root, true, "独立地图窗口没有挂载地图面板");
    assert.equal(result.popout.mapShared, true, "独立窗口没有共享 $gameMap");
    assert.equal(
      result.popout.playerShared,
      true,
      "独立窗口没有共享 $gamePlayer",
    );
    assert.equal(
      result.popout.error,
      null,
      `独立窗口启动失败: ${result.popout.error}`,
    );
  });
}
