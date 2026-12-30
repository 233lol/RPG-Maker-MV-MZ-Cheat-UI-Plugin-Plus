// 这些函数会被序列化后送进游戏页面执行，因此不能引用模块作用域里的变量。

export function installTestApi() {
  const appElement = document.getElementById("app");

  function findComponent(name) {
    const root = appElement ? appElement._vnode : null;
    const seen = new Set();

    function walk(node, depth) {
      if (!node || typeof node !== "object" || depth > 100 || seen.has(node)) {
        return null;
      }
      seen.add(node);

      if (node.component) {
        const instance = node.component;
        if (instance.type && instance.type.name === name) {
          // keep-alive 缓存下来的旧面板仍在 vnode 图里，但它的根元素已经
          // 脱离文档；只接受当前真正挂载在页面上的实例，避免切换同名面板
          // （例如三个数据库编辑器）时拿到上一个面板。
          const proxy = instance.proxy;
          const el = proxy && proxy.$el;
          const detached = el && el.nodeType === 1 && el.isConnected === false;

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

  const api = {
    findComponent,

    main() {
      return this.findComponent("MainComponent")?.proxy || null;
    },

    panel(name) {
      return this.findComponent(name)?.proxy || null;
    },

    async waitFor(fn, timeout = 5000, interval = 50) {
      const deadline = Date.now() + timeout;

      while (Date.now() < deadline) {
        const value = fn();
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, interval));
      }

      return null;
    },

    async openPanel(navName, componentName, timeout = 10000) {
      const main = this.main();
      if (!main) throw new Error("MainComponent 尚未挂载");

      main.openCheatModal(navName);

      // 切换导航后 Vue 的渲染是异步的：同一个组件名被多个导航项复用时
      // （例如敌人 / 技能 / 职业数据库），立即查找会拿到上一个面板。
      await new Promise((resolve) => setTimeout(resolve, 0));

      const panel = await this.waitFor(
        () => this.panel(componentName),
        timeout,
        50,
      );

      if (!panel) {
        throw new Error(`面板 ${componentName} 没有在 ${timeout} ms 内挂载`);
      }

      return panel;
    },

    async startGame() {
      const current = SceneManager._scene;

      // 真实游戏的自定义标题画面（例如 GALV_CustomTitle 的「Press Start」
      // 闪烁）会让 Scene_Title.isBusy() 一直为 true，导致 goto(Scene_Map)
      // 永远停在 _nextScene。无头测试不发按键，直接清掉这个等待状态。
      if (current && current.constructor?.name === "Scene_Title") {
        if (typeof current._pressStart === "boolean") {
          current._pressStart = false;
        }
        if (typeof current._fadeDuration === "number") {
          current._fadeDuration = 0;
        }
      }

      DataManager.setupNewGame();
      SceneManager.goto(Scene_Map);

      const result = await this.waitFor(
        () => {
          if (SceneManager._scene?.constructor?.name !== "Scene_Map") {
            return null;
          }
          if (typeof $gameMap === "undefined" || !$gameMap) return null;
          if ($gameMap.mapId() <= 0) return null;
          if (typeof $dataMap === "undefined" || !$dataMap) return null;

          return {
            scene: SceneManager._scene.constructor.name,
            mapId: $gameMap.mapId(),
            player: { x: $gamePlayer.x, y: $gamePlayer.y },
            gold: $gameParty.gold(),
            party: $gameParty.members().map((actor) => ({
              id: actor.actorId(),
              name: actor.name(),
              hp: actor.hp,
              mhp: actor.mhp,
              mp: actor.mp,
              mmp: actor.mmp,
              level: actor.level,
            })),
          };
        },
        20000,
        100,
      );

      if (!result) throw new Error("新游戏没有在 20 秒内进入地图");

      return result;
    },

    saveExists(slot) {
      if (
        typeof DataManager !== "undefined" &&
        typeof DataManager.savefileExists === "function"
      ) {
        return !!DataManager.savefileExists(slot);
      }

      if (
        typeof StorageManager !== "undefined" &&
        typeof StorageManager.exists === "function"
      ) {
        return !!StorageManager.exists(slot);
      }

      return false;
    },

    async waitSave(slot, timeout = 10000) {
      const ok = await this.waitFor(() => this.saveExists(slot), timeout, 100);

      if (!ok) throw new Error(`存档 ${slot} 没有在 ${timeout} ms 内写入`);

      return true;
    },

    findFreeSlots(count) {
      const max =
        typeof DataManager.maxSavefiles === "function"
          ? DataManager.maxSavefiles()
          : 20;
      const slots = [];

      for (let slot = max; slot >= 1 && slots.length < count; slot--) {
        if (!this.saveExists(slot)) slots.push(slot);
      }

      return slots;
    },

    async waitScene(name, timeout = 15000) {
      return this.waitFor(
        () => SceneManager._scene?.constructor?.name === name,
        timeout,
        100,
      );
    },

    // 快速读档后 SceneManager.goto(Scene_Map) 会异步创建新场景并重新加载
    // $dataMap；隐藏窗口的 rAF 可能被节流，这里主动推进场景切换，直到地图
    // 场景创建完成（_mapNameWindow 已建立）且 $dataMap 加载完毕。
    async settleMapScene(timeout = 15000) {
      const deadline = Date.now() + timeout;

      while (Date.now() < deadline) {
        try {
          if (SceneManager._nextScene) {
            SceneManager.changeScene();
          }

          const scene = SceneManager._scene;

          if (scene && typeof scene.isReady === "function") {
            const ready = scene.isReady();

            if (
              ready &&
              !SceneManager._sceneStarted &&
              typeof scene.start === "function"
            ) {
              scene.start();
              SceneManager._sceneStarted = true;
            }
          }

          if (SceneManager._nextScene) {
            SceneManager.updateMain();
          }
        } catch (error) {
          // 场景过渡中的单帧异常忽略，下一轮继续
        }

        const scene = SceneManager._scene;
        const ready =
          scene &&
          scene.constructor &&
          scene.constructor.name === "Scene_Map" &&
          !SceneManager._nextScene &&
          scene._mapNameWindow &&
          typeof $dataMap !== "undefined" &&
          !!$dataMap &&
          typeof DataManager !== "undefined" &&
          typeof DataManager.isMapLoaded === "function" &&
          DataManager.isMapLoaded() &&
          typeof $gameMap !== "undefined" &&
          !!$gameMap &&
          $gameMap.mapId() > 0;

        if (ready) return true;

        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      return false;
    },
  };

  window.__cheatTest = api;

  return true;
}
