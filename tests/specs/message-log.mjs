import assert from "node:assert/strict";

// 消息记录面板的端到端测试：直接向引擎消息队列写入文本，验证安装的
// Game_Message / Window_Message 钩子能捕获、解码并显示到面板。
export function registerMessageLog({ test, page }) {
  test("消息记录：捕获消息 / 变量转义 / 脸图 / 搜索与清空", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const history = window.__CHEAT_MESSAGE_HISTORY__;

      if (!history) {
        throw new Error("消息历史没有安装到游戏窗口");
      }

      history.clear();
      $gameMessage.clear();

      const marker = "__cheat_message_test__";
      $gameVariables.setValue(1, "变量值");
      const faceActor = ($dataActors || []).find(
        (actor) => actor && actor.faceName,
      );
      const faceName = faceActor ? String(faceActor.faceName) : "Actor1";
      const faceIndex = faceActor ? Number(faceActor.faceIndex) || 0 : 0;

      const originalFace = {
        name:
          typeof $gameMessage.faceName === "function"
            ? $gameMessage.faceName()
            : $gameMessage._faceName,
        index:
          typeof $gameMessage.faceIndex === "function"
            ? $gameMessage.faceIndex()
            : $gameMessage._faceIndex,
      };
      const hasSpeaker = typeof $gameMessage.setSpeakerName === "function";

      try {
        // 先把面板挂载好再写入消息：真实引擎会在下一次地图帧渲染消息框，
        // 渲染时会把同一页的多条 add 合并成一条记录。写入和 refresh 之间
        // 不能有 await，否则测试会因为帧调度而时过时不过。
        const panel = await api.openPanel(
          "message-log-panel",
          "MessageLogPanel",
        );
        panel.search = "";
        panel.refresh();

        $gameMessage.setFaceImage(faceName, faceIndex);

        if (hasSpeaker) {
          $gameMessage.setSpeakerName("测试说话人");
        }

        $gameMessage.add(`${marker} 你好，\\C[2]红色\\C[0]世界`);
        $gameMessage.add(`${marker} 变量：\\V[1]`);
        panel.refresh();

        const rows = panel.rows.filter((row) =>
          String(row.rawText || "").includes(marker),
        );

        if (rows.length < 2) {
          throw new Error(`消息面板只捕获到 ${rows.length} 条测试消息`);
        }

        const first = rows[0];
        const second = rows[1];

        // 搜索只显示匹配项
        panel.search = marker;
        await panel.$nextTick();
        panel.refresh();
        const searchRows = panel.rows.length;
        const searchHasMarker = panel.rows.every((row) =>
          String(row.rawText || "").includes(marker),
        );

        panel.onSizeModeChange("custom");
        panel.preferences.fontSize = 30;
        panel.savePreferences();
        const sizeMode = panel.preferences.sizeMode;
        const fontSize = panel.preferences.fontSize;

        const exported = history.exportText();
        const exportedHasMarker = exported.includes(marker);

        panel.search = "";
        panel.clearLog();
        await panel.$nextTick();
        await new Promise((resolve) => setTimeout(resolve, 0));
        const afterClear = panel.rows.length;
        const emptyText = panel.$el?.innerText || "";

        panel.onSizeModeChange("default");
        panel.savePreferences();

        return {
          count: rows.length,
          firstText: first.text,
          firstFace: first.faceName,
          expectedFace: faceName,
          firstSpeaker: first.speaker,
          secondText: second.text,
          firstMapId: first.mapId,
          searchRows,
          searchHasMarker,
          sizeMode,
          fontSize,
          exportedHasMarker,
          afterClear,
          emptyText,
          hasSpeaker,
        };
      } finally {
        $gameMessage.clear();

        if (originalFace.name) {
          $gameMessage.setFaceImage(originalFace.name, originalFace.index || 0);
        } else {
          $gameMessage.setFaceImage("", 0);
        }

        if (hasSpeaker) {
          $gameMessage.setSpeakerName("");
        }

        history.clear();
      }
    });

    assert.ok(result.count >= 2, "没有捕获到测试消息");
    assert.match(
      result.firstText,
      /你好，红色世界/,
      "颜色转义没有解码成纯文本",
    );
    assert.match(result.secondText, /变量：变量值/, "变量转义没有解码");
    assert.equal(result.firstFace, result.expectedFace, "消息没有记录脸图");
    assert.ok(result.firstMapId > 0, "消息没有记录地图 ID");
    assert.ok(result.searchRows >= 1, "搜索过滤没有结果");
    assert.equal(result.searchHasMarker, true, "搜索结果包含不匹配的消息");
    assert.equal(result.sizeMode, "custom");
    assert.equal(result.fontSize, 30);
    assert.equal(result.exportedHasMarker, true, "导出文本缺少消息");
    assert.equal(result.afterClear, 0, "清空后仍然有记录");
    assert.doesNotMatch(
      result.emptyText,
      /__cheat_message_test__/,
      "清空后界面仍显示旧消息",
    );
  });
}
