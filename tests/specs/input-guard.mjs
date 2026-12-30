import assert from "node:assert/strict";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ARROW_RIGHT = {
  key: "ArrowRight",
  code: "ArrowRight",
  windowsVirtualKeyCode: 39,
  nativeVirtualKeyCode: 39,
};

export function registerInputGuard({ test, page }) {
  test("作弊菜单打开时屏蔽游戏输入，地图事件面板除外", async () => {
    const ready = await page.evaluate(() =>
      window.__cheatTest.waitFor(
        () =>
          SceneManager._scene?.constructor?.name === "Scene_Map" &&
          typeof $gameMap !== "undefined" &&
          $gameMap &&
          $gameMap.mapId() > 0,
        5000,
        100,
      ),
    );

    if (!ready) {
      throw new Error("测试需要先进入地图场景");
    }

    try {
      // 1. 普通面板：焦点在作弊菜单里时，方向键不应传给游戏
      await page.evaluate(async () => {
        const api = window.__cheatTest;
        await api.openPanel("general-panel", "GeneralPanel");
        Input.clear();
        TouchInput.clear();

        const modal = document.getElementById("cheat-modal");
        const focusable =
          modal?.querySelector("button, input, [tabindex]") ?? modal;
        focusable?.focus?.();
      });

      await page.send("Input.dispatchKeyEvent", {
        ...ARROW_RIGHT,
        type: "keyDown",
      });
      // 测试窗口是隐藏的，游戏主循环不会自己跑；手动推一帧，验证引擎读不到按键。
      const during = await page.evaluate(() => {
        Input.update();
        return {
          right: !!Input._currentState.right,
          dir4: Input.dir4,
        };
      });
      await page.send("Input.dispatchKeyEvent", {
        ...ARROW_RIGHT,
        type: "keyUp",
      });

      assert.equal(during.right, false, "作弊菜单打开时游戏仍收到了方向键");
      assert.equal(during.dir4, 0, "作弊菜单打开时游戏方向状态被改变");

      // 2. 点击作弊窗口不应触发游戏点击 / 按下
      const mouse = await page.evaluate(() => {
        const modal = document.getElementById("cheat-modal");
        const rect = modal.getBoundingClientRect();
        const point = {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
          button: 0,
        };

        modal.dispatchEvent(new MouseEvent("mousedown", point));
        modal.dispatchEvent(new MouseEvent("mouseup", point));

        const immediate = TouchInput._mousePressed;

        Input.update();
        TouchInput.update();

        return {
          immediate,
          pressed: TouchInput._mousePressed,
          triggered: TouchInput.isTriggered(),
        };
      });

      assert.equal(mouse.pressed, false, "点击作弊窗口时游戏仍处于按下状态");
      assert.equal(mouse.triggered, false, "点击作弊窗口触发了游戏点击");

      // 2b. 触摸作弊窗口同样不应触发游戏触摸 / 点击
      const touchBlocked = await page.evaluate(() => {
        const modal = document.getElementById("cheat-modal");
        const canvas = Graphics._canvas;
        const rect = canvas.getBoundingClientRect();
        const makeTouch = (target) => ({
          pageX: rect.left + rect.width / 2,
          pageY: rect.top + rect.height / 2,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          identifier: 1,
          target,
        });
        const dispatchTouch = (target, type) => {
          const touch = makeTouch(target);
          const event = new Event(type, {
            bubbles: true,
            cancelable: true,
          });

          Object.defineProperty(event, "changedTouches", { value: [touch] });
          Object.defineProperty(event, "touches", {
            value: type === "touchend" || type === "touchcancel" ? [] : [touch],
          });
          Object.defineProperty(event, "targetTouches", { value: [] });
          target.dispatchEvent(event);
        };

        Input.clear();
        TouchInput.clear();
        dispatchTouch(modal, "touchstart");
        TouchInput.update();
        const screenPressed = !!TouchInput._screenPressed;
        const triggered = TouchInput.isTriggered();

        dispatchTouch(modal, "touchend");
        TouchInput.update();
        TouchInput.clear();

        return { screenPressed, triggered };
      });

      assert.equal(
        touchBlocked.screenPressed,
        false,
        "触摸作弊窗口时游戏仍处于按下状态",
      );
      assert.equal(touchBlocked.triggered, false, "触摸作弊窗口触发了游戏点击");

      // 3. 地图事件面板：允许键盘 / 鼠标输入，方便边看地图边操作游戏
      await page.evaluate(async () => {
        const api = window.__cheatTest;
        await api.openPanel("map-event-panel", "MapEventPanel");
        Input.clear();
        TouchInput.clear();
        document.activeElement?.blur?.();
      });

      await page.send("Input.dispatchKeyEvent", {
        ...ARROW_RIGHT,
        type: "keyDown",
      });
      await sleep(100);
      const mapEvent = await page.evaluate(() => {
        Input.update();
        return {
          right: !!Input._currentState.right,
          dir4: Input.dir4,
        };
      });
      await page.send("Input.dispatchKeyEvent", {
        ...ARROW_RIGHT,
        type: "keyUp",
      });

      assert.equal(
        mapEvent.right,
        true,
        "地图事件面板打开时方向键没有传给游戏",
      );
      assert.equal(mapEvent.dir4, 6, "地图事件面板打开时游戏方向没有生效");

      const mapEventMouse = await page.evaluate(() => {
        const canvas = Graphics._canvas;
        const rect = canvas.getBoundingClientRect();
        const point = {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
          button: 0,
        };

        canvas.dispatchEvent(new MouseEvent("mousedown", point));
        TouchInput.update();

        const pressed = TouchInput._mousePressed;
        const triggered = TouchInput.isTriggered();

        canvas.dispatchEvent(new MouseEvent("mouseup", point));
        TouchInput.update();

        return { pressed, triggered };
      });

      assert.equal(
        mapEventMouse.pressed,
        true,
        "地图事件面板打开时鼠标按下没有传给游戏",
      );
      assert.equal(
        mapEventMouse.triggered,
        true,
        "地图事件面板打开时鼠标点击没有传给游戏",
      );

      const mapEventTouch = await page.evaluate(() => {
        const canvas = Graphics._canvas;
        const rect = canvas.getBoundingClientRect();
        const makeTouch = () => ({
          pageX: rect.left + rect.width / 2,
          pageY: rect.top + rect.height / 2,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          identifier: 1,
          target: canvas,
        });
        const dispatchTouch = (type) => {
          const touch = makeTouch();
          const event = new Event(type, {
            bubbles: true,
            cancelable: true,
          });

          Object.defineProperty(event, "changedTouches", { value: [touch] });
          Object.defineProperty(event, "touches", {
            value: type === "touchend" || type === "touchcancel" ? [] : [touch],
          });
          Object.defineProperty(event, "targetTouches", { value: [] });
          canvas.dispatchEvent(event);
        };

        Input.clear();
        TouchInput.clear();
        dispatchTouch("touchstart");
        TouchInput.update();
        const pressed = TouchInput.isPressed();
        const triggered = TouchInput.isTriggered();

        dispatchTouch("touchend");
        TouchInput.update();
        const released = !TouchInput.isPressed();
        TouchInput.clear();

        return { pressed, triggered, released };
      });

      assert.equal(
        mapEventTouch.pressed,
        true,
        "地图事件面板打开时触摸没有传给游戏",
      );
      assert.equal(
        mapEventTouch.triggered,
        true,
        "地图事件面板打开时触摸点击没有传给游戏",
      );
      assert.equal(
        mapEventTouch.released,
        true,
        "地图事件面板打开时触摸抬起没有传给游戏",
      );
    } finally {
      await page.evaluate(() => {
        try {
          Input.clear();
          TouchInput.clear();
          window.__cheatTest.main()?.closeCheatModal?.();
        } catch (error) {
          // ignore
        }
      });
    }
  });
}
