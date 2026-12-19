// Chromium 在 ResizeObserver 回调里同步修改布局时会派发
// "ResizeObserver loop completed with undelivered notifications" 错误事件。
// 它只是观察循环的提示，但 MZ/MV 的 SceneManager.onError 会把它当成致命错误：
// 停掉游戏循环并显示错误页。这里只过滤这一条已知消息，其他错误照常处理。
function isResizeObserverLoopEvent(event: any) {
  return String((event && event.message) || "").startsWith(
    "ResizeObserver loop",
  );
}

function ignoreResizeObserverLoopErrors(): void {
  // 在 window 上捕获拦截。本文件在引擎脚本之后、SceneManager.run 之前执行，
  // 所以监听器注册得比 SceneManager.setupEventHandlers 更早；同时用捕获阶段，
  // 避免游戏插件包装过的 onError 再弹一次错误页。
  if (
    typeof window !== "undefined" &&
    typeof window.addEventListener === "function" &&
    !window.__CHEAT_RESIZE_OBSERVER_GUARD__
  ) {
    const guard = (event: any) => {
      if (isResizeObserverLoopEvent(event)) {
        event.stopImmediatePropagation();
      }
    };

    // 暴露给自动化测试，便于确认拦截器已经安装。
    window.__CHEAT_RESIZE_OBSERVER_GUARD__ = guard;
    window.addEventListener("error", guard, true);
  }

  if (typeof SceneManager === "undefined" || !SceneManager) {
    return;
  }

  const original = SceneManager.onError;

  if (
    typeof original !== "function" ||
    original.__cheatResizeObserverFiltered
  ) {
    return;
  }

  function onErrorFiltered(this: any, event: any) {
    if (isResizeObserverLoopEvent(event)) {
      return;
    }

    return original.apply(this, arguments);
  }

  onErrorFiltered.__cheatResizeObserverFiltered = true;
  SceneManager.onError = onErrorFiltered;
}

function validateNwjsVersion(): boolean {
  if (!(typeof require === "function" && typeof process === "object")) {
    return true;
  }

  const nwjsVersion = process.versions["node-webkit"];
  const minRequiredNwjsVersion = "0.44.0";

  if (!nwjsVersion) {
    // 拿不到版本号时不做判断，避免 undefined.localeCompare 抛错
    return true;
  }

  const lowVersion =
    nwjsVersion.localeCompare(minRequiredNwjsVersion, undefined, {
      numeric: true,
    }) < 0;

  if (lowVersion) {
    // import.js 是 classic script，不能 import strings.js，这里用内联文案；
    // 语言按浏览器语言探测（与界面默认检测一致）。
    const lang = (() => {
      try {
        return String(navigator.language || "").toLowerCase();
      } catch (error: any) {
        return "";
      }
    })();

    const warningLocale = lang.startsWith("zh")
      ? "zh-CN"
      : lang.startsWith("ja")
        ? "ja"
        : lang.startsWith("ko")
          ? "ko"
          : "en";

    const warningMessages = {
      "zh-CN": `游戏使用的 Node Webkit 版本过低，作弊插件可能无法正常工作。
  - 当前版本=${nwjsVersion}，最低要求=${minRequiredNwjsVersion}

点击「确定」查看解决方案。`,
      en: `The game's Node Webkit version is too low for the cheat plugin.
  - current=${nwjsVersion}, minimum required=${minRequiredNwjsVersion}
The cheat may not work properly.

Click "OK" to see the solution.`,
      ja: `ゲームの Node Webkit バージョンが低すぎるため、チートプラグインが正しく動作しない可能性があります。
  - 現在=${nwjsVersion}、最低要件=${minRequiredNwjsVersion}

「OK」を押すと解決方法を表示します。`,
      ko: `게임의 Node Webkit 버전이 너무 낮아 치트 플러그인이 제대로 동작하지 않을 수 있습니다.
  - 현재 버전=${nwjsVersion}, 최소 요구=${minRequiredNwjsVersion}

"확인"을 누르면 해결 방법을 보여 줍니다.`,
    };

    const docsUrl =
      "https://github.com/233lol/RPG-Maker-MV-MZ-Cheat-UI-Plugin-Plus#readme";

    if (window.confirm(warningMessages[warningLocale])) {
      window.open(docsUrl, "_blank");
    }
    return false;
  }

  return true;
}

function applyCheat(): void {
  // 插件 / 启动器 / 热重载可能再次加载本文件。重复执行会创建第二个
  // #app、第二套 Vue 实例和 window 监听，必须在入口处拦截。
  if (window.__CHEAT_APPLIED__) {
    console.warn("[cheat plugin] 作弊模块已经初始化，跳过重复加载");
    return;
  }

  window.__CHEAT_APPLIED__ = true;

  ignoreResizeObserverLoopErrors();

  function __addScript(type: string, src: string): HTMLScriptElement {
    const cheatScript = document.createElement("script");
    cheatScript.type = type;
    cheatScript.src = src;

    document.body.appendChild(cheatScript);

    return cheatScript;
  }

  // add <div id='app'> node for vue（重试时复用，避免出现两个 #app）
  let appDiv =
    typeof document.getElementById === "function"
      ? document.getElementById("app")
      : null;

  if (!appDiv) {
    appDiv = document.createElement("div");
    appDiv.id = "app";
    appDiv.style.cssText =
      "position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 2147483647;";

    document.body.appendChild(appDiv);
  }

  // import in head：只做增量插入，不要用 innerHTML += ——
  // 那等价于「把整个 head 序列化成字符串再整段重新解析」，游戏自带的
  // link / style / meta 会全部销毁重建，既有样式表可能被重新请求并引起闪烁。
  const cheatStyleSheets = [
    "cheat/css/roboto.css",
    "cheat/css/materialdesignicons.css",
    "cheat/css/vuetify.css",
    "cheat/css/main.css",
  ];

  // 按数组顺序依次追加，保证层叠顺序（vuetify.css 在 main.css 之前），与原实现一致；
  // 已存在相同 href 时跳过，重复执行不会插入两份
  cheatStyleSheets.forEach((href) => {
    if (document.querySelector(`link[href="${href}"]`)) {
      return;
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  });

  // import in body
  const setupScript = __addScript("module", "cheat/init/setup.js");

  // setup.js 加载失败（文件缺失 / 路径错误 / 被拦截）时允许下次重新加载。
  // 否则 __CHEAT_APPLIED__ 会一直为 true，启动器重试也不会再执行。
  if (typeof setupScript.addEventListener === "function") {
    setupScript.addEventListener("error", () => {
      window.__CHEAT_APPLIED__ = false;
      console.error("[cheat plugin] 加载 cheat/init/setup.js 失败，可重试");
    });
  }
}

// 版本过低只弹提示、不阻断：无论校验结果如何都继续加载 cheat（保持原有行为）
validateNwjsVersion();
applyCheat();
