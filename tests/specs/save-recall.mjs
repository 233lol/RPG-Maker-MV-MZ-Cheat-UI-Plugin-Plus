import assert from "node:assert/strict";

// 保存位置面板：输入别名与标签、持久化、带过滤复制 / 删除、地图预览与传送。
export function registerSaveRecall({ test, page }) {
  test("保存位置面板：别名标签持久化 / 复制 / 搜索 / 预览 / 传送", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const { KEY_VALUE_STORAGE } = await import(
        new URL("cheat/init/setup.js", document.baseURI).href
      );

      const originalRaw = KEY_VALUE_STORAGE.getItem("cheat.locations");
      const originalPosition = { x: $gamePlayer.x, y: $gamePlayer.y };
      const originalMapId = $gameMap.mapId();
      let panel = null;

      try {
        KEY_VALUE_STORAGE.removeItem("cheat.locations");
        panel = await api.openPanel("save-recall-panel", "SaveRecallPanel");
        panel.loadLocations();
        await panel.$nextTick();

        const ready = await api.waitFor(
          () => panel.locations && panel.currentMapName,
          10000,
          100,
        );

        if (!ready) {
          throw new Error("保存位置面板没有就绪");
        }

        panel.search = "";
        panel.locationAliasInput = "E2E recall";
        panel.locationTagsInput = ["shop", "boss", "shop"];
        panel.onAddLocation();
        await panel.$nextTick();

        const savedRaw = KEY_VALUE_STORAGE.getItem("cheat.locations");
        const savedJson = JSON.parse(savedRaw || "[]");
        const item = panel.tableItems[0];
        const afterAdd = {
          count: panel.locations.length,
          aliasCleared: panel.locationAliasInput === "",
          tagsCleared: panel.locationTagsInput.length === 0,
          savedCount: savedJson.length,
          savedName: savedJson[0]?.name,
          savedTags: savedJson[0]?.tags,
          itemName: item?.name,
          itemTags: item?.tags,
          itemMapName: item?.mapName,
          itemMapId: item?.mapId,
          itemCoord: item?.coord,
          locationMapId: panel.locations[0]?.mapId,
          locationCoord: {
            x: panel.locations[0]?.x,
            y: panel.locations[0]?.y,
          },
          currentMapName: panel.currentMapName,
        };

        // 复制带标签的位置
        panel.copyLocation(item);
        await panel.$nextTick();
        const copied = panel.locations[1];
        const afterCopy = {
          count: panel.locations.length,
          name: copied?.name,
          tags: Array.isArray(copied?.tags) ? [...copied.tags] : copied?.tags,
          sameTagsRef: copied?.tags === panel.locations[0]?.tags,
        };

        // 搜索能匹配标签与名称
        panel.search = "boss";
        await panel.$nextTick();
        const searchByTag = panel.filteredTableItems.length;
        panel.search = "copy";
        await panel.$nextTick();
        const searchByCopy = panel.filteredTableItems.length;
        const filteredItem = panel.filteredTableItems[0];
        panel.search = "no-such-location";
        await panel.$nextTick();
        const searchMiss = panel.filteredTableItems.length;
        panel.search = "";
        await panel.$nextTick();

        // 预览地图
        panel.showLocationPreview(item);
        await panel.$nextTick();
        const preview = await api.waitFor(
          () => {
            const component = api.panel("MapPreview");
            return component && component.mapData ? component : null;
          },
          10000,
          100,
        );
        const previewState = {
          modal: panel.previewLocation
            ? {
                name: panel.previewLocation.name,
                mapId: panel.previewLocation.mapId,
                x: panel.previewLocation.x,
                y: panel.previewLocation.y,
              }
            : null,
          component: preview
            ? {
                mapId: preview.mapId,
                x: preview.x,
                y: preview.y,
              }
            : null,
        };

        // 过滤状态下删除仍按原始下标删除正确条目
        panel.search = "copy";
        await panel.$nextTick();
        panel.removeLocation(filteredItem.locationIndex);
        panel.search = "";
        await panel.$nextTick();
        const afterRemoveFiltered = {
          count: panel.locations.length,
          remainingName: panel.locations[0]?.name,
          persistedCount: JSON.parse(
            KEY_VALUE_STORAGE.getItem("cheat.locations") || "[]",
          ).length,
        };

        // 传送到当前地图内的另一个格子
        const mapWidth = $gameMap.width();
        const mapHeight = $gameMap.height();
        const targetX =
          originalPosition.x + 1 < mapWidth
            ? originalPosition.x + 1
            : Math.max(0, originalPosition.x - 1);
        const targetY =
          originalPosition.y + 1 < mapHeight
            ? originalPosition.y + 1
            : Math.max(0, originalPosition.y - 1);

        $gamePlayer.setPosition(originalPosition.x, originalPosition.y);
        panel.teleportLocation(originalMapId, targetX, targetY);
        const afterTeleport = {
          reservedMapId: $gamePlayer._newMapId,
          x: $gamePlayer.x,
          y: $gamePlayer.y,
        };

        // 再添加一个位置会按当前坐标写入
        $gamePlayer.clearTransferInfo();
        $gamePlayer.setPosition(originalPosition.x, originalPosition.y);
        panel.locationAliasInput = "Second spot";
        panel.locationTagsInput = ["npc"];
        panel.onAddLocation();
        await panel.$nextTick();
        const lastLocation = panel.locations[panel.locations.length - 1];
        const afterSecondAdd = {
          count: panel.locations.length,
          last: lastLocation
            ? {
                name: lastLocation.name,
                tags: Array.isArray(lastLocation.tags)
                  ? [...lastLocation.tags]
                  : lastLocation.tags,
              }
            : null,
        };

        return {
          mapId: originalMapId,
          afterAdd,
          afterCopy,
          searchByTag,
          searchByCopy,
          searchMiss,
          previewState,
          afterRemoveFiltered,
          target: { x: targetX, y: targetY },
          afterTeleport,
          afterSecondAdd,
        };
      } finally {
        $gamePlayer.clearTransferInfo();
        $gamePlayer.setPosition(originalPosition.x, originalPosition.y);

        if (originalRaw === null) {
          KEY_VALUE_STORAGE.removeItem("cheat.locations");
        } else {
          KEY_VALUE_STORAGE.setItem("cheat.locations", originalRaw);
        }

        if (panel) {
          try {
            panel.search = "";
            panel.previewLocation = null;
            panel.loadLocations();
          } catch (error) {
            // ignore
          }
        }
      }
    });

    assert.equal(result.afterAdd.count, 1, "没有添加保存位置");
    assert.equal(result.afterAdd.aliasCleared, true, "添加后别名输入没有清空");
    assert.equal(result.afterAdd.tagsCleared, true, "添加后标签输入没有清空");
    assert.equal(result.afterAdd.savedCount, 1, "位置没有持久化");
    assert.equal(result.afterAdd.savedName, "E2E recall");
    assert.deepEqual(result.afterAdd.savedTags, ["shop", "boss"]);
    assert.equal(result.afterAdd.itemName, "E2E recall");
    assert.deepEqual(result.afterAdd.itemTags, ["shop", "boss"]);
    assert.ok(
      result.afterAdd.itemMapName && result.afterAdd.itemMapName !== "NULL",
      `保存位置缺少地图名: ${result.afterAdd.itemMapName}`,
    );
    assert.equal(result.afterAdd.itemMapId, result.mapId);
    assert.deepEqual(result.afterAdd.itemCoord, result.afterAdd.locationCoord);

    assert.equal(result.afterCopy.count, 2, "复制位置失败");
    assert.equal(result.afterCopy.name, "E2E recall (copy)");
    assert.deepEqual(result.afterCopy.tags, ["shop", "boss"]);
    assert.equal(result.afterCopy.sameTagsRef, false, "复制位置共享了标签数组");

    assert.equal(result.searchByTag, 2, "标签搜索没有匹配到两个位置");
    assert.equal(result.searchByCopy, 1, "按名称搜索副本失败");
    assert.equal(result.searchMiss, 0, "不存在的位置应搜索为空");

    assert.ok(result.previewState.modal, "没有设置预览位置");
    assert.equal(result.previewState.modal.mapId, result.mapId);
    assert.deepEqual(
      {
        x: result.previewState.modal.x,
        y: result.previewState.modal.y,
      },
      result.afterAdd.locationCoord,
    );
    assert.ok(result.previewState.component, "地图预览组件没有加载地图");
    assert.equal(result.previewState.component.mapId, result.mapId);

    assert.equal(result.afterRemoveFiltered.count, 1, "过滤状态删除数量不正确");
    assert.equal(result.afterRemoveFiltered.remainingName, "E2E recall");
    assert.equal(result.afterRemoveFiltered.persistedCount, 1);

    assert.equal(result.afterTeleport.reservedMapId, result.mapId);
    assert.deepEqual(
      { x: result.afterTeleport.x, y: result.afterTeleport.y },
      result.target,
    );

    assert.equal(result.afterSecondAdd.count, 2, "第二次添加位置失败");
    assert.equal(result.afterSecondAdd.last.name, "Second spot");
    assert.deepEqual(result.afterSecondAdd.last.tags, ["npc"]);
  });
}
