import assert from "node:assert/strict";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function centerOf(page, selector) {
  return page.evaluate((target) => {
    const element = document.querySelector(target);

    if (!element) {
      throw new Error(`找不到元素: ${target}`);
    }

    const rect = element.getBoundingClientRect();

    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
    };
  }, selector);
}

export function registerTouch({ test, page }) {
  test("桌面鼠标环境不启用触屏样式", async () => {
    const desktop = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const wasTouch =
        document.documentElement.classList.contains("cheat-touch-ui");

      await api.openPanel("general-panel", "GeneralPanel");
      await new Promise((resolve) => setTimeout(resolve, 80));

      const action = document.querySelector(".cheat-window-action");
      const drag = document.querySelector(".cheat-window-drag");
      const actionRect = action?.getBoundingClientRect();
      const dragRect = drag?.getBoundingClientRect();

      api.main()?.closeCheatModal?.();
      await api.waitFor(
        () => !document.getElementById("cheat-modal"),
        1000,
        20,
      );

      return {
        wasTouch,
        actionHeight: actionRect?.height || 0,
        dragHeight: dragRect?.height || 0,
      };
    });

    assert.equal(desktop.wasTouch, false, "桌面鼠标环境误入了触屏模式");
    assert.ok(
      desktop.actionHeight > 0 && desktop.actionHeight < 43.5,
      `桌面窗口按钮高度被触屏样式改变: ${desktop.actionHeight}`,
    );
    assert.ok(
      desktop.dragHeight > 0 && desktop.dragHeight < 44,
      `桌面标题栏高度被触屏样式改变: ${desktop.dragHeight}`,
    );
  });

  test("触屏：真实触摸点按、滚动和输入隔离", async () => {
    await page.setTouchEmulation(true);

    try {
      const ready = await page.evaluate(() =>
        window.__cheatTest.waitFor(
          () => {
            if (typeof SceneManager === "undefined") return false;
            if (SceneManager._scene?.constructor?.name === "Scene_Map") {
              return typeof $gameMap !== "undefined" && $gameMap?.mapId() > 0;
            }
            return false;
          },
          300,
          50,
        ),
      );

      if (!ready) {
        await page.evaluate(() => window.__cheatTest.startGame());
      }

      // 打开一个内容足够长的面板，后面的真实触摸滑动才有可滚动区域。
      await page.evaluate(async () => {
        const api = window.__cheatTest;

        await api.openPanel("appearance-panel", "AppearancePanel");

        const modal = api.findComponent("CheatModal")?.proxy;

        if (!modal) {
          throw new Error("没有找到作弊窗口");
        }

        // 小视口下窗口初始会自动铺满；先恢复成普通窗口，再缩到需要抽屉导航
        // 的宽度，否则 updateGeometry 会被最大化状态忽略。
        modal.maximized = false;
        modal.__restoreGeometry = null;
        modal.updateGeometry({ x: 8, y: 8, width: 480, height: 600 });
        await new Promise((resolve) => setTimeout(resolve, 120));
      });

      // 第一次真实触摸会把混合设备切换成触屏模式；先点空白标题栏，避免
      // 触发按钮语义，只验证布局切换和游戏输入隔离。
      const titleBar = await centerOf(page, ".cheat-window-drag");
      await page.evaluate(() => {
        Input.clear();
        TouchInput.clear();
        window.__cheatTouchProbe = [];
        window.addEventListener(
          "touchstart",
          (event) => {
            window.__cheatTouchProbe.push({
              prevented: event.defaultPrevented,
              target: event.target?.id || event.target?.className || "",
            });
          },
          { capture: false, once: true },
        );
      });
      await page.tap(titleBar.left + 12, titleBar.y);
      await sleep(120);

      const activated = await page.evaluate(() => {
        const modal = document.getElementById("cheat-modal");

        TouchInput.update();
        Input.update();

        return {
          touchProbe: window.__cheatTouchProbe || [],
          touchClass:
            document.documentElement.classList.contains("cheat-touch-ui"),
          inputMode: document.documentElement.dataset.cheatInput,
          modalTouch: modal?.classList.contains("cheat-window--touch"),
          gameTriggered: TouchInput.isTriggered(),
          gamePressed: !!(
            TouchInput._mousePressed ||
            TouchInput._pressed ||
            TouchInput._events?.pressed
          ),
        };
      });

      assert.equal(activated.touchClass, true, "触摸后没有进入触屏模式");
      assert.equal(activated.inputMode, "touch", "触屏输入模式没有同步到 DOM");
      assert.equal(activated.modalTouch, true, "作弊窗口没有应用触屏模式");
      assert.ok(
        activated.touchProbe.length === 1 &&
          activated.touchProbe[0].prevented === false,
        "落在作弊窗口上的真实触摸被游戏 TouchInput 当成画布触摸处理",
      );
      assert.equal(
        activated.gameTriggered,
        false,
        "真实触摸作弊窗口时触发了游戏点击",
      );
      assert.equal(
        activated.gamePressed,
        false,
        "真实触摸作弊窗口时游戏仍记录了按下状态",
      );

      const sizes = await page.evaluate(() => {
        const rects = (selector) =>
          [...document.querySelectorAll(selector)]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            })
            .map((element) => {
              const rect = element.getBoundingClientRect();
              return { width: rect.width, height: rect.height };
            });

        const drag = document.querySelector(".cheat-window-drag");

        return {
          windowActions: rects(".cheat-window .cheat-window-action"),
          panelButtons: rects("#cheat-modal .panel-root .v-btn"),
          fields: rects("#cheat-modal .panel-root .v-field"),
          tabs: rects("#cheat-modal .panel-root .v-tab"),
          dragFits: !!drag && drag.scrollWidth <= drag.clientWidth + 1,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        };
      });

      assert.ok(sizes.windowActions.length >= 4, "窗口操作按钮数量异常");
      assert.equal(
        sizes.dragFits,
        true,
        "480px 宽的触屏窗口里顶栏按钮溢出，无法点到右侧按钮",
      );

      for (const button of sizes.windowActions) {
        assert.ok(
          button.width >= 43.5 && button.height >= 43.5,
          `窗口按钮热区不足 44px: ${button.width}x${button.height}`,
        );
      }

      for (const button of sizes.panelButtons) {
        assert.ok(
          button.height >= 43.5,
          `面板按钮高度不足 44px: ${button.height}`,
        );
      }

      for (const field of sizes.fields) {
        assert.ok(field.height >= 43.5, `输入框高度不足 44px: ${field.height}`);
      }

      for (const tab of sizes.tabs) {
        assert.ok(tab.height >= 43.5, `标签页高度不足 44px: ${tab.height}`);
      }

      // 真实触摸打开导航抽屉，再点遮罩关闭；两步都使用 CDP 触摸事件。
      const menu = await centerOf(page, '[data-cheat-window-action="menu"]');
      await page.tap(menu.x, menu.y);

      const drawer = await page.evaluate(async () => {
        const nav = await window.__cheatTest.waitFor(
          () => document.querySelector(".cheat-nav-shell--overlay"),
          1500,
          30,
        );

        if (!nav) return null;

        const navRect = nav.getBoundingClientRect();
        const items = [...nav.querySelectorAll(".v-list-item")]
          .map((item) => item.getBoundingClientRect().height)
          .filter((height) => height > 0);

        return {
          left: navRect.left,
          right: navRect.right,
          top: navRect.top,
          bottom: navRect.bottom,
          items,
        };
      });

      assert.ok(drawer, "触摸菜单按钮没有打开导航抽屉");
      assert.ok(
        drawer.items.length > 0 &&
          drawer.items.every((height) => height >= 47.5),
        `导航项高度不足 48px: ${drawer.items.join(", ")}`,
      );

      const modalRect = await centerOf(page, ".cheat-window");
      const backdropX = Math.min(modalRect.right - 16, drawer.right + 40);
      await page.tap(backdropX, (drawer.top + drawer.bottom) / 2);

      const drawerClosed = await page.evaluate(() =>
        window.__cheatTest.waitFor(
          () => !document.querySelector(".cheat-nav-shell--overlay"),
          3000,
          50,
        ),
      );

      assert.ok(drawerClosed, "触摸遮罩没有关闭导航抽屉");

      // 真实触摸滑动应滚动面板内容，而不是被窗口拖动 / 缩放拦截。
      const scrollBefore = await page.evaluate(() => {
        const scroller = document.querySelector(".cheat-panel-scroll");

        if (!scroller) throw new Error("没有找到面板滚动容器");

        scroller.scrollTop = 0;
        const rect = scroller.getBoundingClientRect();

        return {
          top: scroller.scrollTop,
          max: scroller.scrollHeight - scroller.clientHeight,
          left: rect.left,
          startY: rect.bottom - 70,
          endY: rect.top + 90,
        };
      });

      assert.ok(scrollBefore.max > 80, "外观面板内容不够长，无法验证触摸滚动");

      await page.swipe({
        fromX: scrollBefore.left + 8,
        fromY: scrollBefore.startY,
        toX: scrollBefore.left + 8,
        toY: scrollBefore.endY,
        steps: 10,
        duration: 240,
      });
      await sleep(350);

      const scrollAfter = await page.evaluate(() => {
        const scroller = document.querySelector(".cheat-panel-scroll");
        return scroller ? scroller.scrollTop : -1;
      });

      assert.ok(
        scrollAfter > scrollBefore.top + 30,
        `触摸滑动没有滚动面板: ${scrollBefore.top} -> ${scrollAfter}`,
      );

      // 表格行、行内输入框和行操作按钮也必须放大到可以准确点按。
      await page.evaluate(async () => {
        const api = window.__cheatTest;
        await api.openPanel("item-setting-panel", "ItemSettingPanel");
        await new Promise((resolve) => setTimeout(resolve, 160));
      });

      const tableSizes = await page.evaluate(() => {
        const rects = (selector) =>
          [...document.querySelectorAll(selector)]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            })
            .map((element) => {
              const rect = element.getBoundingClientRect();
              return { width: rect.width, height: rect.height };
            });

        return {
          rows: rects("#cheat-modal .panel-root .v-table tbody tr"),
          rowActions: rects("#cheat-modal .panel-root .cheat-row-action"),
          inlineInputs: rects("#cheat-modal .panel-root .inline-field-input"),
        };
      });

      assert.ok(tableSizes.rows.length > 0, "物品面板没有渲染表格行");
      assert.ok(tableSizes.rowActions.length > 0, "物品面板没有渲染行操作按钮");
      assert.ok(
        tableSizes.inlineInputs.length > 0,
        "物品面板没有渲染行内输入框",
      );

      for (const row of tableSizes.rows) {
        assert.ok(row.height >= 47.5, `表格行高度不足 48px: ${row.height}`);
      }
      for (const action of tableSizes.rowActions) {
        assert.ok(
          action.width >= 43.5 && action.height >= 43.5,
          `行操作按钮热区不足 44px: ${action.width}x${action.height}`,
        );
      }
      for (const input of tableSizes.inlineInputs) {
        assert.ok(
          input.height >= 43.5,
          `行内输入框高度不足 44px: ${input.height}`,
        );
      }

      // 新增的能力增减益与道具数据库编辑器在窄屏触屏下不应横向溢出，
      // 行列表和输入框仍需保持至少 44px 的可点击高度。
      const newLayouts = await page.evaluate(async () => {
        const api = window.__cheatTest;
        const measure = () => {
          const root = document.querySelector(".cheat-panel-scroll");
          const rects = (selector) =>
            [...document.querySelectorAll(selector)]
              .filter((element) => {
                const rect = element.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
              })
              .map((element) => {
                const rect = element.getBoundingClientRect();
                return {
                  width: rect.width,
                  height: rect.height,
                  scrollWidth: element.scrollWidth,
                  clientWidth: element.clientWidth,
                };
              });

          return {
            rootOverflow:
              root && root.scrollWidth > root.clientWidth + 1
                ? root.scrollWidth - root.clientWidth
                : 0,
            rows: rects(".cheat-buff-row"),
            binds: rects(".cheat-buff-row .v-field"),
            watchButtons: rects(".cheat-buff-row .v-btn"),
          };
        };

        const stats = await api.openPanel(
          "stats-setting-panel",
          "StatsSettingPanel",
        );
        await api.waitFor(() => stats.actors.length > 0, 5000, 50);
        stats.selectedSubTab = "states";
        await stats.$nextTick();
        await new Promise((resolve) => setTimeout(resolve, 80));
        const statsLayout = measure();

        const database = await api.openPanel(
          "item-database-panel",
          "DatabaseEditorPanel",
        );
        await api.waitFor(
          () => database.state && database.rows.length > 0,
          10000,
          100,
        );
        await new Promise((resolve) => setTimeout(resolve, 80));
        const databaseRoot = document.querySelector(".cheat-panel-scroll");
        const databaseLayout = {
          rootOverflow:
            databaseRoot &&
            databaseRoot.scrollWidth > databaseRoot.clientWidth + 1
              ? databaseRoot.scrollWidth - databaseRoot.clientWidth
              : 0,
          choices: [...document.querySelectorAll(".database-editor__choice")]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            })
            .map((element) => {
              const rect = element.getBoundingClientRect();
              return { width: rect.width, height: rect.height };
            }),
          fields: [
            ...document.querySelectorAll(
              ".database-editor__inspector .v-field",
            ),
          ]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            })
            .map((element) => element.getBoundingClientRect().height),
        };

        return { statsLayout, databaseLayout };
      });

      const { statsLayout, databaseLayout } = newLayouts;

      assert.equal(
        statsLayout.rootOverflow,
        0,
        `角色面板在窄屏触屏下横向溢出 ${statsLayout.rootOverflow}px`,
      );
      assert.ok(statsLayout.rows.length > 0, "角色面板没有渲染能力增减益行");
      for (const row of statsLayout.rows) {
        assert.ok(
          row.scrollWidth <= row.clientWidth + 1,
          `能力增减益行横向溢出: ${row.scrollWidth} > ${row.clientWidth}`,
        );
      }
      for (const field of statsLayout.binds) {
        assert.ok(
          field.height >= 43.5,
          `增减益输入框高度不足 44px: ${field.height}`,
        );
      }
      for (const button of statsLayout.watchButtons) {
        assert.ok(
          button.width >= 43.5 && button.height >= 43.5,
          `增减益监视按钮热区不足 44px: ${button.width}x${button.height}`,
        );
      }

      assert.equal(
        databaseLayout.rootOverflow,
        0,
        `数据库编辑器在窄屏触屏下横向溢出 ${databaseLayout.rootOverflow}px`,
      );
      assert.ok(
        databaseLayout.choices.length > 0,
        "数据库编辑器没有渲染记录列表",
      );
      for (const choice of databaseLayout.choices) {
        assert.ok(
          choice.height >= 43.5,
          `数据库记录行高度不足 44px: ${choice.height}`,
        );
      }
      for (const height of databaseLayout.fields) {
        assert.ok(height >= 43.5, `数据库输入框高度不足 44px: ${height}`);
      }

      // 点击关闭按钮（真实触摸）后窗口立即移除；随后游戏画布应重新收到触摸。
      const close = await centerOf(page, ".cheat-window-action--close");
      await page.tap(close.x, close.y);

      const closed = await page.evaluate(() =>
        window.__cheatTest.waitFor(
          () => !document.getElementById("cheat-modal"),
          3000,
          50,
        ),
      );

      assert.ok(closed, "触摸关闭按钮没有关闭作弊窗口");

      const canvas = await page.evaluate(() => {
        const element = document.querySelector("#gameCanvas, canvas");

        if (!element) return null;

        const rect = element.getBoundingClientRect();
        Input.clear();
        TouchInput.clear();

        // RPG Maker 的 TouchInput 在收到画布上的触摸时会 preventDefault。
        // 在 window 冒泡阶段记录这个结果，避免游戏主循环提前消费触发状态。
        window.__cheatTouchProbe = [];
        window.addEventListener(
          "touchstart",
          (event) => {
            window.__cheatTouchProbe.push({
              prevented: event.defaultPrevented,
              target: event.target?.id || event.target?.className || "",
            });
          },
          { capture: false, once: true },
        );

        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      });

      if (canvas) {
        await page.tap(canvas.x, canvas.y);
        await sleep(80);
        const resumed = await page.evaluate(() => {
          const probe = window.__cheatTouchProbe || [];
          TouchInput.clear();
          Input.clear();
          return probe;
        });

        assert.ok(
          resumed.length === 1 && resumed[0].prevented === true,
          "关闭作弊窗口后游戏 TouchInput 没有再处理画布触摸",
        );
      }
    } finally {
      await page.evaluate(() => {
        const api = window.__cheatTest;

        if (document.getElementById("cheat-modal")) {
          api?.main()?.closeCheatModal?.();
        }

        // 测试环境恢复成鼠标主指针，避免后面的收尾检查沿用触屏样式。
        document.body.dispatchEvent(
          new PointerEvent("pointerdown", {
            pointerType: "mouse",
            bubbles: true,
          }),
        );
      });
      await page.setTouchEmulation(false);
    }
  });
}
