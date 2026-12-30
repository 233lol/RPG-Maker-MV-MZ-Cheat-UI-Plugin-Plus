import assert from "node:assert/strict";

const PANELS = [
  { nav: "general-panel", component: "GeneralPanel" },
  { nav: "game-system-panel", component: "GameSystemPanel" },
  { nav: "health-setting-panel", component: "HealthSettingPanel" },
  { nav: "stats-setting-panel", component: "StatsSettingPanel" },
  { nav: "party-panel", component: "PartyPanel" },
  { nav: "actor-setting-panel", component: "StatsSettingPanel" },
  { nav: "item-setting-panel", component: "ItemSettingPanel" },
  { nav: "weapon-setting-panel", component: "WeaponSettingPanel" },
  { nav: "armor-setting-panel", component: "ArmorSettingPanel" },
  { nav: "skill-setting-panel", component: "SkillSettingPanel" },
  { nav: "variable-setting-panel", component: "VariableSettingPanel" },
  { nav: "global-variable-panel", component: "GlobalVariablePanel" },
  { nav: "switch-setting-panel", component: "SwitchSettingPanel" },
  { nav: "save-recall-panel", component: "SaveRecallPanel" },
  { nav: "save-slot-panel", component: "SaveSlotPanel" },
  { nav: "save-backup-panel", component: "SaveBackupPanel" },
  { nav: "teleport-panel", component: "TeleportPanel" },
  { nav: "map-event-panel", component: "MapEventPanel" },
  { nav: "snapshot-panel", component: "SnapshotPanel" },
  { nav: "event-analyzer-panel", component: "EventAnalyzerPanel" },
  { nav: "watcher-panel", component: "WatcherPanel" },
  { nav: "message-log-panel", component: "MessageLogPanel" },
  { nav: "enemy-database-panel", component: "DatabaseEditorPanel" },
  { nav: "troop-panel", component: "TroopPanel" },
  { nav: "item-database-panel", component: "DatabaseEditorPanel" },
  { nav: "weapon-database-panel", component: "DatabaseEditorPanel" },
  { nav: "armor-database-panel", component: "DatabaseEditorPanel" },
  { nav: "skill-database-panel", component: "DatabaseEditorPanel" },
  { nav: "class-database-panel", component: "DatabaseEditorPanel" },
  { nav: "state-database-panel", component: "DatabaseEditorPanel" },
  { nav: "utility-panel", component: "UtilityPanel" },
  { nav: "game-options-panel", component: "GameOptionsPanel" },
  { nav: "appearance-panel", component: "AppearancePanel" },
  { nav: "shortcut-panel", component: "ShortcutPanel" },
  { nav: "about-panel", component: "AboutPanel" },
];

function isVersionAtLeast(actual, minimum) {
  const parse = (value) =>
    String(value || "0")
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(actual);
  const b = parse(minimum);

  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const left = a[i] || 0;
    const right = b[i] || 0;
    if (left !== right) return left > right;
  }

  return true;
}

export function registerCore({ test, page, type, state }) {
  test("nw.js + RPG Maker 环境正常", async () => {
    const info = await page.evaluate(() => ({
      engine: typeof Utils !== "undefined" ? Utils.RPGMAKER_NAME : null,
      nwjs: typeof Utils !== "undefined" ? Utils.isNwjs() : false,
      nwVersion:
        typeof process !== "undefined" ? process.versions["node-webkit"] : null,
      scene: SceneManager._scene?.constructor?.name || null,
      pageError: document.getElementById("errorPrinter")?.innerText || null,
      title: document.title,
    }));

    assert.equal(info.engine, type === "mv" ? "MV" : "MZ");
    assert.equal(info.nwjs, true, "Utils.isNwjs() 应为 true");
    assert.ok(info.nwVersion, "拿不到 nw.js 版本");
    assert.ok(
      isVersionAtLeast(info.nwVersion, "0.44.0"),
      `nw.js 版本过低: ${info.nwVersion}`,
    );
    assert.equal(info.pageError, null, `游戏页面报错:\n${info.pageError}`);
    assert.ok(info.scene, "SceneManager 没有启动任何场景");

    state.environment = info;
  });

  test("真实游戏插件已加载，加密资源开关可用", async () => {
    const info = await page.evaluate(() => {
      const enabled = ($plugins || [])
        .filter((plugin) => plugin && plugin.status && plugin.name)
        .map((plugin) => plugin.name);
      const loaded =
        typeof PluginManager !== "undefined" &&
        Array.isArray(PluginManager._scripts)
          ? PluginManager._scripts.slice()
          : [];
      const hasEncryptedImages =
        typeof Utils !== "undefined" &&
        typeof Utils.hasEncryptedImages === "function"
          ? !!Utils.hasEncryptedImages()
          : !!(
              typeof Decrypter !== "undefined" && Decrypter.hasEncryptedImages
            );
      const hasEncryptedAudio =
        typeof Utils !== "undefined" &&
        typeof Utils.hasEncryptedAudio === "function"
          ? !!Utils.hasEncryptedAudio()
          : !!(typeof Decrypter !== "undefined" && Decrypter.hasEncryptedAudio);

      return {
        enabledCount: enabled.length,
        loadedCount: loaded.length,
        loadedEnabled: enabled.every((name) => loaded.includes(name)),
        missingEnabled: enabled.filter((name) => !loaded.includes(name)),
        hasEncryptedImages,
        hasEncryptedAudio,
        decryptReady:
          (typeof Utils !== "undefined" &&
            typeof Utils.decryptArrayBuffer === "function") ||
          (typeof Decrypter !== "undefined" &&
            typeof Decrypter.decryptArrayBuffer === "function"),
        error: document.getElementById("errorPrinter")?.innerText || null,
      };
    });

    assert.ok(info.enabledCount > 0, "真实游戏没有启用任何插件");
    assert.ok(info.loadedCount > 0, "插件脚本没有加载");
    assert.equal(
      info.loadedEnabled,
      true,
      `启用的插件没有全部出现在加载列表里: ${info.missingEnabled.join(", ")}`,
    );
    assert.equal(info.error, null, `游戏页面报错:\n${info.error}`);

    if (info.hasEncryptedImages || info.hasEncryptedAudio) {
      assert.equal(info.decryptReady, true, "加密资源已启用，但缺少解密函数");
    }
  });

  test("作弊 UI 已挂载，样式表与 Vue 组件可用", async () => {
    const info = await page.evaluate(() => {
      const app = document.getElementById("app");
      const application = app?.querySelector(".v-application");
      const styles = [...document.querySelectorAll("link[rel=stylesheet]")]
        .map((link) => link.getAttribute("href"))
        .filter(Boolean);
      const main = window.__cheatTest.main();

      return {
        hasApp: !!app,
        hasVnode: !!app?._vnode,
        hasVuetifyRoot: !!application,
        mainMounted: !!main,
        mainKeys: main ? Object.keys(main).slice(0, 20) : [],
        styles,
        error: document.getElementById("errorPrinter")?.innerText || null,
      };
    });

    assert.equal(info.hasApp, true, "缺少 #app");
    assert.equal(info.hasVnode, true, "#app 上没有 Vue vnode");
    assert.equal(info.hasVuetifyRoot, true, "Vuetify 根节点没有渲染");
    assert.equal(info.mainMounted, true, "MainComponent 没有挂载");
    assert.equal(info.error, null, `游戏页面报错:\n${info.error}`);

    for (const required of [
      "cheat/css/vuetify.css",
      "cheat/css/main.css",
      "cheat/css/materialdesignicons.css",
    ]) {
      assert.ok(
        info.styles.some((href) => href.includes(required)),
        `缺少样式表 ${required}，实际加载: ${info.styles.join(", ")}`,
      );
    }
  });

  test("开始新游戏并进入地图", async () => {
    const game = await page.evaluate(() => window.__cheatTest.startGame());

    assert.equal(game.scene, "Scene_Map");
    assert.ok(game.mapId > 0, `地图 ID 无效: ${game.mapId}`);
    assert.ok(game.party.length > 0, "队伍里没有角色");
    assert.ok(
      game.party.every((actor) => actor.mhp > 0),
      "角色最大 HP 异常",
    );
    assert.ok(Number.isFinite(game.gold), "金币数值异常");

    state.game = game;
  });

  test("Ctrl+C 键盘快捷键打开 / 关闭作弊窗口", async () => {
    await page.evaluate(() => {
      const main = window.__cheatTest.main();
      if (main && main.show) main.show = false;
    });

    await page.dispatchShortcut({
      key: "c",
      code: "KeyC",
      keyCode: 67,
      modifiers: 2, // Ctrl
    });

    const opened = await page.waitFor(
      () => {
        const main = window.__cheatTest.main();
        return main?.show && !!document.querySelector("#cheat-modal");
      },
      { timeout: 5000, label: "Ctrl+C 打开作弊窗口" },
    );

    assert.equal(opened, true);

    const nav = await page.evaluate(() => {
      const modal = document.querySelector("#cheat-modal");
      const items = [...modal.querySelectorAll(".cheat-nav .v-list-item")];
      return {
        count: items.length,
        titles: items
          .map((item) =>
            item.querySelector(".v-list-item-title")?.textContent?.trim(),
          )
          .filter(Boolean),
      };
    });

    assert.ok(nav.count >= 16, `导航项数量异常: ${nav.count}`);
    for (const title of ["常用", "物品", "全局变量", "存档", "设置"]) {
      assert.ok(nav.titles.includes(title), `导航缺少「${title}」`);
    }

    // 「设置」「存档」默认折叠，展开后才显示各自子项
    const groupsRevealed = await page.evaluate(async () => {
      const modal = document.querySelector("#cheat-modal");
      const activatorFor = (title) =>
        [...modal.querySelectorAll(".cheat-nav .v-list-item")].find(
          (item) => item.textContent.trim() === title,
        );
      const settings = activatorFor("设置");
      const saves = activatorFor("存档");

      if (!settings || !saves) {
        return false;
      }

      settings.click();
      saves.click();
      await new Promise((resolve) => setTimeout(resolve, 350));

      const titles = [
        ...modal.querySelectorAll(".cheat-nav .v-list-item-title"),
      ].map((element) => element.textContent.trim());

      return (
        titles.includes("快捷键") &&
        titles.includes("外观") &&
        titles.includes("存档时间机器")
      );
    });

    assert.equal(groupsRevealed, true, "展开设置 / 存档分组后应看到子项");

    await page.dispatchShortcut({
      key: "c",
      code: "KeyC",
      keyCode: 67,
      modifiers: 2,
    });

    const closed = await page.waitFor(() => !window.__cheatTest.main()?.show, {
      timeout: 5000,
      label: "Ctrl+C 关闭作弊窗口",
    });

    assert.equal(closed, true);
  });

  test("关闭作弊窗口立即移除 DOM，打开时仍有淡入动画", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const main = api.main();

      main.openCheatModal("general-panel");
      await main.$nextTick();

      const modal = document.getElementById("cheat-modal");
      const animationName = modal
        ? getComputedStyle(modal).animationName || ""
        : "";

      main.closeCheatModal();
      await main.$nextTick();
      const afterNextTick = !!document.getElementById("cheat-modal");

      // 旧实现用 v-fade-transition，关闭后元素还会在 DOM 里停留约 0.3 秒。
      await new Promise((resolve) => setTimeout(resolve, 60));
      const afterDelay = !!document.getElementById("cheat-modal");

      return {
        opened: !!modal,
        animationName,
        afterNextTick,
        afterDelay,
        show: main.show,
      };
    });

    assert.equal(result.opened, true, "作弊窗口没有打开");
    assert.ok(
      result.animationName.includes("cheat-window-fade-in"),
      `打开时缺少淡入动画（实际: ${result.animationName || "无"}）`,
    );
    assert.equal(
      result.afterNextTick,
      false,
      "关闭后窗口没有在下一个渲染帧立即移除（仍会遮挡界面）",
    );
    assert.equal(result.afterDelay, false, "关闭后窗口仍残留在 DOM 中");
    assert.equal(result.show, false);
  });

  test(`${PANELS.length} 个面板全部能挂载并读取游戏数据`, async () => {
    const result = await page.evaluate(async (panels) => {
      const api = window.__cheatTest;
      const output = {};

      for (const { nav, component } of panels) {
        const proxy = await api.openPanel(nav, component);
        const metrics = {
          items: proxy.items?.length,
          actors: proxy.actors?.length,
          partyMembers: proxy.partyRows?.length,
          availableActors: proxy.availableRows?.length,
          allSkills: proxy.allSkills?.length,
          variables: proxy.variableNames?.length,
          switches: proxy.switchNames?.length,
          maps: proxy.maps?.length,
          shortcuts: proxy.shortcuts?.length,
          ready: proxy.ready,
          backups: Array.isArray(proxy.backups)
            ? proxy.backups.length
            : undefined,
          locations: Array.isArray(proxy.locations)
            ? proxy.locations.length
            : undefined,
          slots: Array.isArray(proxy.slots) ? proxy.slots.length : undefined,
          entries: Array.isArray(proxy.entries)
            ? proxy.entries.length
            : undefined,
          loaded: proxy.initialLoaded,
          mapId: proxy.currentMapId,
          rows: Array.isArray(proxy.rows) ? proxy.rows.length : undefined,
          troops: Array.isArray(proxy.troops) ? proxy.troops.length : undefined,
          enemyOptions: Array.isArray(proxy.enemyOptions)
            ? proxy.enemyOptions.length
            : undefined,
          snapshots: Array.isArray(proxy.snapshots)
            ? proxy.snapshots.length
            : undefined,
          available: proxy.available,
          treeRows: Array.isArray(proxy.treeRows)
            ? proxy.treeRows.length
            : undefined,
          browseRows: Array.isArray(proxy.browseRows)
            ? proxy.browseRows.length
            : undefined,
          databaseKind: proxy.databaseKind,
        };

        if (component === "GlobalVariablePanel") {
          await api.waitFor(() => proxy.initialLoaded, 15000, 100);
          metrics.loaded = proxy.initialLoaded;
          metrics.entries = proxy.entries?.length;
        }

        if (component === "MapEventPanel") {
          await api.waitFor(() => proxy.currentMapId > 0, 10000, 100);
          metrics.mapId = proxy.currentMapId;
        }

        if (component === "EventAnalyzerPanel") {
          await api.waitFor(
            () => proxy.db && proxy.availableMaps.length > 0,
            10000,
            100,
          );
          metrics.maps = proxy.availableMaps.length;
        }

        if (component === "DatabaseEditorPanel") {
          await api.waitFor(() => proxy.state, 10000, 100);
          metrics.rows = proxy.rows.length;
        }

        if (component === "TroopPanel") {
          await api.waitFor(
            () => proxy.troops.length > 0 && proxy.enemyOptions.length > 0,
            10000,
            100,
          );
          metrics.troops = proxy.troops.length;
          metrics.enemyOptions = proxy.enemyOptions.length;
        }

        if (component === "SnapshotPanel") {
          await api.waitFor(() => proxy.available === true, 5000, 50);
          metrics.available = proxy.available;
          metrics.snapshots = proxy.snapshots?.length;
        }

        if (component === "WatcherPanel") {
          await api.waitFor(() => Array.isArray(proxy.rows), 5000, 50);
          metrics.rows = proxy.rows.length;
        }

        if (component === "MessageLogPanel") {
          await api.waitFor(() => Array.isArray(proxy.rows), 5000, 50);
        }

        output[nav] = {
          nav,
          mounted: !!proxy,
          componentName: proxy.$options?.name,
          current: api.main()?.currentComponentName,
          metrics,
        };
      }

      const versionModule = await import(
        new URL("cheat/version.js", document.baseURI).href
      );

      await api.openPanel("general-panel", "GeneralPanel");
      const modalText = document.querySelector("#cheat-modal")?.innerText || "";

      return {
        panels: output,
        databaseCounts: {
          items: ($dataItems || []).length,
          weapons: ($dataWeapons || []).length,
          armors: ($dataArmors || []).length,
        },
        databaseRowCounts: {
          items: ($dataItems || []).filter((row) => row && row.id > 0).length,
          weapons: ($dataWeapons || []).filter((row) => row && row.id > 0)
            .length,
          armors: ($dataArmors || []).filter((row) => row && row.id > 0).length,
        },
        version: versionModule.RPGVERSION,
        semver: versionModule.RPGSEMVER,
        modalText,
      };
    }, PANELS);

    for (const { nav, component } of PANELS) {
      const panel = result.panels[nav];
      assert.ok(panel, `${component} 没有返回信息`);
      assert.equal(panel.mounted, true, `${component} 没有挂载`);
      assert.equal(panel.nav, nav);
      assert.equal(panel.current, nav, `${component} 对应的导航项没有激活`);
    }

    const metrics = (nav) => result.panels[nav].metrics;

    assert.equal(
      metrics("game-system-panel").ready,
      true,
      "游戏统计面板没有就绪",
    );
    assert.ok(metrics("stats-setting-panel").actors >= 1, "属性面板没有角色");
    assert.ok(metrics("party-panel").partyMembers >= 1, "队伍面板没有队伍成员");
    // 真实游戏可能没有防具等数据库分类，列表长度应与当前游戏数据一致。
    assert.equal(
      metrics("item-setting-panel").items,
      result.databaseCounts.items,
      "道具列表数量与 $dataItems 不一致",
    );
    assert.equal(
      metrics("weapon-setting-panel").items,
      result.databaseCounts.weapons,
      "武器列表数量与 $dataWeapons 不一致",
    );
    assert.equal(
      metrics("armor-setting-panel").items,
      result.databaseCounts.armors,
      "防具列表数量与 $dataArmors 不一致",
    );
    assert.ok(metrics("skill-setting-panel").actors >= 1, "技能面板没有角色");
    assert.ok(metrics("skill-setting-panel").allSkills > 0, "技能列表为空");
    assert.ok(metrics("variable-setting-panel").variables > 0, "变量列表为空");
    assert.ok(metrics("switch-setting-panel").switches > 0, "开关列表为空");
    assert.ok(metrics("teleport-panel").maps > 0, "传送地图列表为空");
    assert.ok(metrics("shortcut-panel").shortcuts > 0, "快捷键列表为空");
    assert.ok(
      metrics("global-variable-panel").loaded,
      "全局变量面板没有完成初始化",
    );
    assert.ok(metrics("global-variable-panel").entries > 0, "全局变量列表为空");
    assert.ok(
      metrics("event-analyzer-panel").maps > 0,
      "事件分析器没有地图列表",
    );
    assert.ok(metrics("enemy-database-panel").rows > 0, "敌人数据库为空");
    assert.equal(
      metrics("item-database-panel").rows,
      result.databaseRowCounts.items,
      "道具数据库行数与 $dataItems 不一致",
    );
    assert.equal(
      metrics("weapon-database-panel").rows,
      result.databaseRowCounts.weapons,
      "武器数据库行数与 $dataWeapons 不一致",
    );
    assert.equal(
      metrics("armor-database-panel").rows,
      result.databaseRowCounts.armors,
      "防具数据库行数与 $dataArmors 不一致",
    );
    assert.ok(metrics("skill-database-panel").rows > 0, "技能数据库为空");
    assert.ok(metrics("class-database-panel").rows > 0, "职业数据库为空");
    assert.ok(metrics("troop-panel").troops > 0, "敌群面板没有敌群");
    assert.ok(metrics("troop-panel").enemyOptions > 0, "敌群面板没有敌人选项");
    assert.equal(metrics("snapshot-panel").available, true, "快照面板不可用");
    assert.ok(
      Number.isInteger(metrics("watcher-panel").rows),
      "监视面板没有渲染列表",
    );
    assert.equal(
      metrics("enemy-database-panel").databaseKind,
      "enemy",
      "敌人数据库面板类型不正确",
    );
    assert.equal(
      metrics("item-database-panel").databaseKind,
      "item",
      "道具数据库面板类型不正确",
    );
    assert.equal(
      metrics("weapon-database-panel").databaseKind,
      "weapon",
      "武器数据库面板类型不正确",
    );
    assert.equal(
      metrics("armor-database-panel").databaseKind,
      "armor",
      "防具数据库面板类型不正确",
    );
    assert.equal(
      metrics("skill-database-panel").databaseKind,
      "skill",
      "技能数据库面板类型不正确",
    );
    assert.equal(
      metrics("class-database-panel").databaseKind,
      "class",
      "职业数据库面板类型不正确",
    );
    assert.equal(
      metrics("map-event-panel").mapId,
      state.game.mapId,
      "地图事件面板的当前地图 ID 不正确",
    );

    assert.ok(result.version, "version.js 没有导出 RPGVERSION");
    assert.ok(result.semver, "version.js 没有导出 RPGSEMVER");
    assert.ok(
      result.modalText.includes(`v${result.semver}`),
      `界面上没有显示语义化版本（期望 v${result.semver}）`,
    );
    assert.ok(
      result.modalText.includes(result.version),
      `界面上没有显示 commit（期望 ${result.version}）`,
    );

    state.version = result.version;
  });

  test("面板操作过程中没有作弊脚本异常", async () => {
    const errors = page.getCheatErrors();
    assert.deepEqual(errors, [], `作弊脚本产生异常:\n${errors.join("\n")}`);
  });
}
