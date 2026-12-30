import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  collectBattleAssetDescriptors,
  prepareBattleAssets,
  prepareTroopBattleAssets,
} from "../../cheat-engine/www/cheat/js/battle/BattleAssets.js";
import { startTroopBattle } from "../../cheat-engine/www/cheat/js/battle/EncounterTools.js";

class FakeBitmap {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.ready = true;
    this.error = false;
  }

  isReady() {
    return this.ready;
  }

  isError() {
    return this.error;
  }
}

function makeGame(rootDir, overrides = {}) {
  const modules = { fs, path, url: { fileURLToPath } };

  return {
    location: {
      href: pathToFileURL(path.join(rootDir, "index.html")).href,
    },
    require: (name) => modules[name],
    Bitmap: FakeBitmap,
    ImageManager: {
      _cache: {},
      _system: {},
      loadBitmapFromUrl() {},
    },
    $dataEnemies: [
      null,
      { id: 1, battlerName: "Goblin", battlerHue: 30 },
      { id: 2, battlerName: "" },
    ],
    $gameParty: {
      members: () => [
        {
          actorId: () => 1,
          faceName: () => "Hero",
          battlerName: () => "HeroSv",
        },
      ],
    },
    $dataActors: [null, { faceName: "Hero", battlerName: "HeroSv" }],
    $gameSystem: {
      isSideView: () => false,
      battleback1Name: () => "Grassland",
      battleback2Name: () => "Grassland",
    },
    ...overrides,
  };
}

function writeFile(dir, relative) {
  const full = path.join(dir, ...relative.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, "");
}

test("collectBattleAssetDescriptors：收集敌群 / 角色 / 战场素材并去重", () => {
  assert.deepEqual(collectBattleAssetDescriptors(null, [1]), []);

  const rows = collectBattleAssetDescriptors(
    makeGame(os.tmpdir()),
    [1, 1, 2, 0, -1, 99],
  );
  const keys = rows.map((row) => `${row.folder}/${row.name}/${row.hue}`);

  assert.ok(keys.includes("enemies/Goblin/30"));
  assert.ok(keys.includes("faces/Hero/0"));
  assert.ok(!keys.includes("sv_actors/HeroSv/0"));
  assert.ok(keys.includes("battlebacks1/Grassland/0"));
  assert.ok(keys.includes("battlebacks2/Grassland/0"));
  assert.ok(keys.includes("system/Shadow2/0"));
  assert.equal(rows.filter((row) => row.name === "Goblin").length, 1);

  const sideViewRows = collectBattleAssetDescriptors(
    makeGame(os.tmpdir(), {
      $gameSystem: {
        isSideView: () => true,
        battleback1Name: () => {
          throw new Error("boom");
        },
        battleback2Name: () => null,
      },
    }),
    [1],
  );
  const sideKeys = sideViewRows.map((row) => `${row.folder}/${row.name}`);
  assert.ok(sideKeys.includes("sv_enemies/Goblin"));
  assert.ok(sideKeys.includes("sv_actors/HeroSv"));
  assert.ok(!sideKeys.includes("enemies/Goblin"));

  // 角色方法抛错 / 缺少方法时安全回退到数据库字段。
  const fallbackRows = collectBattleAssetDescriptors(
    {
      $dataEnemies: [null, { battlerName: "Slime" }],
      $dataActors: [null, { faceName: "FaceA", battlerName: "BattlerA" }],
      $gameSystem: { isSideView: () => true },
      $gameParty: {
        members: () => [
          {
            _actorId: 1,
            actorId: () => {
              throw new Error("no id");
            },
            faceName: () => {
              throw new Error("no face");
            },
            battlerName: () => {
              throw new Error("no battler");
            },
          },
          {
            actorId: () => 1,
            _faceName: "DirectFace",
            _battlerName: "DirectBattler",
          },
          null,
        ],
      },
    },
    [1],
  );
  const fallbackKeys = fallbackRows.map((row) => `${row.folder}/${row.name}`);
  assert.ok(fallbackKeys.includes("sv_enemies/Slime"));
  assert.ok(fallbackKeys.includes("faces/FaceA"));
  assert.ok(fallbackKeys.includes("sv_actors/BattlerA"));
  assert.ok(fallbackKeys.includes("faces/DirectFace"));
  assert.ok(fallbackKeys.includes("sv_actors/DirectBattler"));

  // 队伍读取抛错时不中断。
  assert.doesNotThrow(() =>
    collectBattleAssetDescriptors(
      {
        $dataEnemies: [],
        $gameParty: {
          members() {
            throw new Error("party unavailable");
          },
        },
      },
      [],
    ),
  );
});

test("prepareBattleAssets：缺失文件写入 MZ 缓存，已存在 / 加密文件不覆盖", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-assets-"));

  try {
    writeFile(dir, "img/enemies/Exists.png");
    writeFile(dir, "img/enemies/Encrypted.png_");
    writeFile(dir, "img/faces/Hero.png");
    writeFile(dir, "img/system/Shadow2.png");
    writeFile(dir, "img/system/Weapons1.rpgmvp");

    const game = makeGame(dir, {
      $dataEnemies: [
        null,
        { battlerName: "Exists" },
        { battlerName: "Encrypted" },
        { battlerName: "Missing", battlerHue: 60 },
      ],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "MissingBack",
        battleback2Name: () => "Grass",
      },
    });

    const replaced = prepareBattleAssets(game, [1, 2, 3]);
    const names = replaced.map((row) => row.name);

    assert.ok(names.includes("Missing"));
    assert.ok(names.includes("MissingBack"));
    assert.ok(names.includes("Grass"));
    assert.ok(!names.includes("Exists"));
    assert.ok(!names.includes("Encrypted"));

    const missing = game.ImageManager._cache["img/enemies/Missing.png"];
    assert.ok(missing instanceof FakeBitmap);
    assert.equal(missing.isReady(), true);

    const missingBack =
      game.ImageManager._cache["img/battlebacks1/MissingBack.png"];
    assert.ok(missingBack instanceof FakeBitmap);
    assert.equal(game.ImageManager._cache["img/enemies/Exists.png"], undefined);
    assert.equal(
      game.ImageManager._system["img/system/Shadow2.png"],
      undefined,
    );
    assert.ok(game.ImageManager._system["img/system/Weapons2.png"]);

    // 已缓存但处于 error 状态的位图会被占位图替换；正常位图保留。
    const errorBitmap = new FakeBitmap(1, 1);
    errorBitmap.error = true;
    game.ImageManager._cache["img/enemies/Missing.png"] = errorBitmap;
    game.ImageManager._system["img/system/Shadow2.png"] = new FakeBitmap(1, 1);
    const replacedAgain = prepareBattleAssets(game, [3]);
    assert.ok(replacedAgain.some((row) => row.name === "Missing"));
    assert.notEqual(
      game.ImageManager._cache["img/enemies/Missing.png"],
      errorBitmap,
    );
    assert.ok(replacedAgain.every((row) => row.name !== "Shadow2"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareBattleAssets：兼容 MV ImageManager 缓存键与 Hue", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-mv-"));

  try {
    const items = {};
    const add = [];
    const imageCache = {
      _items: items,
      get(key) {
        return items[key]?.bitmap || null;
      },
      add(key, bitmap) {
        add.push(key);
        items[key] = { key, bitmap };
      },
    };
    const game = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing", battlerHue: 120 }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      ImageManager: {
        _imageCache: imageCache,
        _generateCacheKey: (file, hue) => `${file}:${hue}`,
        loadNormalBitmap() {},
      },
    });

    const replaced = prepareBattleAssets(game, [1]);
    assert.ok(replaced.some((row) => row.name === "Missing"));
    assert.ok(add.includes("img/enemies/Missing.png:120"));
    assert.ok(
      items["img/enemies/Missing.png:120"].bitmap instanceof FakeBitmap,
    );

    // 没有 get / add / generateCacheKey 的兼容分支。
    const fallbackItems = {};
    const fallbackGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing2" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      ImageManager: {
        _imageCache: { _items: fallbackItems },
        loadNormalBitmap() {},
      },
    });
    prepareBattleAssets(fallbackGame, [1]);
    assert.ok(fallbackItems["img/enemies/Missing2.png:0"].bitmap);

    // 没有可写缓存 / 位图构造失败 / 名称不安全时安全返回。
    const noCacheGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing3" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      ImageManager: { _imageCache: {}, loadNormalBitmap() {} },
    });
    assert.deepEqual(prepareBattleAssets(noCacheGame, [1]), []);

    const noBitmapGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing3" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      Bitmap: undefined,
      ImageManager: { _cache: {} },
    });
    assert.deepEqual(prepareBattleAssets(noBitmapGame, [1]), []);

    const badBitmapGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing3" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      Bitmap: class {
        constructor() {
          throw new Error("bitmap failed");
        }
      },
      ImageManager: { _cache: {} },
    });
    assert.deepEqual(prepareBattleAssets(badBitmapGame, [1]), []);

    const plainBitmapGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing4" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      Bitmap: class {
        constructor() {
          this.width = 1;
          this.height = 1;
        }
      },
      ImageManager: { _cache: {} },
    });
    prepareBattleAssets(plainBitmapGame, [1]);
    const plain =
      plainBitmapGame.ImageManager._cache["img/enemies/Missing4.png"];
    assert.equal(plain.isReady(), true);
    assert.equal(plain.isError(), false);

    // 缓存写入抛错时忽略该素材。
    const throwingCache = {};
    Object.defineProperty(throwingCache, "img/enemies/Throw.png", {
      configurable: true,
      set() {
        throw new Error("readonly cache");
      },
    });
    const throwGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Throw" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
      ImageManager: { _cache: throwingCache },
    });
    assert.ok(
      prepareBattleAssets(throwGame, [1]).every((row) => row.name !== "Throw"),
    );

    const unsafeGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "../Secret" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.ok(
      prepareBattleAssets(unsafeGame, [1]).every(
        (row) => row.name !== "../Secret",
      ),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareBattleAssets：探测分支、缺失目录与回退逻辑", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-probe-"));

  try {
    writeFile(dir, "img/enemies/Exists.png");
    writeFile(dir, "img/enemies/Sub/Child.png");

    const base = makeGame(dir, {
      $dataEnemies: [
        null,
        { battlerName: "Exists" },
        { battlerName: "Sub/Child" },
        { battlerName: "Missing" },
      ],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });

    // 非 file:// 环境无法探测，不改动缓存。
    const remote = makeGame(dir, {
      location: { href: "https://example.com/game/index.html" },
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.deepEqual(prepareBattleAssets(remote, [1]), []);

    // 缺少 require / 缺少 fs / path 模块时直接返回。
    assert.deepEqual(
      prepareBattleAssets(
        { ...base, require: undefined, $dataEnemies: base.$dataEnemies },
        [1],
      ),
      [],
    );
    const missingModules = makeGame(dir, {
      require: () => null,
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.deepEqual(prepareBattleAssets(missingModules, [1]), []);

    // url.fileURLToPath 抛错时手动解析 file URL；readdirSync 失败时退回 existsSync。
    const fakeFs = {
      readdirSync() {
        throw new Error("unreadable");
      },
      existsSync(target) {
        return target.endsWith("Exists.png");
      },
    };
    let urlCalls = 0;
    const fallbackGame = makeGame(dir, {
      require(name) {
        if (name === "fs") return fakeFs;
        if (name === "path") return path;
        if (name === "url") {
          urlCalls += 1;
          return {
            fileURLToPath() {
              throw new Error("no file url");
            },
          };
        }
        return null;
      },
      $dataEnemies: [
        null,
        { battlerName: "Exists" },
        { battlerName: "Missing" },
      ],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    const replaced = prepareBattleAssets(fallbackGame, [1, 2]);
    assert.ok(replaced.some((row) => row.name === "Missing"));
    assert.ok(!replaced.some((row) => row.name === "Exists"));
    assert.ok(urlCalls >= 1);

    // 目录不可读且没有 existsSync 时返回 null（不误判缺失）。
    const unknownFs = {
      readdirSync() {
        throw new Error("unreadable");
      },
    };
    const unknownGame = makeGame(dir, {
      require(name) {
        if (name === "fs") return unknownFs;
        if (name === "path") return path;
        return { fileURLToPath };
      },
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.deepEqual(prepareBattleAssets(unknownGame, [1]), []);

    // 路径名含非法字符 / .. 时跳过。
    const weirdGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "a\\b" }, { battlerName: "a:b" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.ok(
      prepareBattleAssets(weirdGame, [1, 2]).every(
        (row) => row.name !== "a\\b" && row.name !== "a:b",
      ),
    );

    // 缺少文件且位图不可用。
    const noManager = makeGame(dir, {
      ImageManager: undefined,
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.deepEqual(prepareBattleAssets(noManager, [1]), []);

    // 没有文件描述时直接返回空。
    assert.deepEqual(
      prepareBattleAssets({ $gameParty: { members: () => [] } }, []),
      [],
    );
    assert.deepEqual(prepareBattleAssets(null, [1]), []);

    // 拦截器 / 文件读取抛错时安全降级。
    const throwsGame = makeGame(dir, {
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.doesNotThrow(() => prepareBattleAssets(throwsGame, [1]));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareBattleAssets：chrome-extension 页面按 NW.js 应用目录探测素材", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-ext-"));

  try {
    writeFile(dir, "img/enemies/Exists.png");

    const game = makeGame(dir, {
      location: { href: "chrome-extension://abcdef/index.html" },
      nw: { App: { startPath: dir } },
      $dataEnemies: [
        null,
        { battlerName: "Exists" },
        { battlerName: "Missing" },
      ],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    const replaced = prepareBattleAssets(game, [1, 2]);
    const names = replaced.map((row) => row.name);
    assert.ok(names.includes("Missing"));
    assert.ok(!names.includes("Exists"));

    // 没有 nw.App.startPath 时回退 require('process').cwd()。
    const cwdGame = makeGame(dir, {
      location: { href: "chrome-extension://abcdef/index.html" },
      require(name) {
        if (name === "fs") return fs;
        if (name === "path") return path;
        if (name === "url") return { fileURLToPath };
        if (name === "process") return { cwd: () => dir };
        return null;
      },
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    assert.ok(
      prepareBattleAssets(cwdGame, [1]).some((row) => row.name === "Missing"),
    );

    // nw 对象读取抛错 / startPath 为空时不影响。
    const badNw = makeGame(dir, {
      location: { href: "chrome-extension://abcdef/index.html" },
      $dataEnemies: [null, { battlerName: "Missing" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });
    Object.defineProperty(badNw, "nw", {
      get() {
        throw new Error("no nw");
      },
    });
    assert.doesNotThrow(() => prepareBattleAssets(badNw, [1]));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareBattleAssets：MV chrome-extension 页面探测 www/img 资源目录", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-mv-www-"));

  try {
    writeFile(dir, "www/img/enemies/Exists.png");

    for (const startPath of [dir, path.join(dir, "www")]) {
      const game = makeGame(dir, {
        location: { href: "chrome-extension://abcdef/www/index.html" },
        nw: { App: { startPath } },
        $dataEnemies: [
          null,
          { battlerName: "Exists" },
          { battlerName: "Missing" },
        ],
        $gameParty: { members: () => [] },
        $gameSystem: {
          isSideView: () => false,
          battleback1Name: () => "",
          battleback2Name: () => "",
        },
      });
      const replaced = prepareBattleAssets(game, [1, 2]);
      const names = replaced.map((row) => row.name);

      assert.ok(names.includes("Missing"), "缺失战斗图应写入占位位图");
      assert.ok(!names.includes("Exists"), "存在的战斗图不应被覆盖");
      assert.ok(game.ImageManager._cache["img/enemies/Missing.png"]);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareTroopBattleAssets：读取敌群成员并忽略无效敌群", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-troop-"));

  try {
    const game = makeGame(dir, {
      $dataTroops: [
        null,
        {
          id: 1,
          members: [{ enemyId: 1 }, { enemyId: 0 }, { enemyId: "2" }, null],
        },
        { id: 2, members: "bad" },
        null,
      ],
      $dataEnemies: [
        null,
        { battlerName: "MissingA" },
        { battlerName: "MissingB" },
      ],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });

    const replaced = prepareTroopBattleAssets(game, 1);
    const names = replaced.map((row) => row.name);
    assert.ok(names.includes("MissingA"));
    assert.ok(names.includes("MissingB"));
    assert.deepEqual(prepareTroopBattleAssets(game, 2), []);
    assert.deepEqual(prepareTroopBattleAssets(game, 99), []);
    assert.deepEqual(prepareTroopBattleAssets(null, 1), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("EncounterTools：敌群缺图片文件时自动补齐占位图后仍可开战", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-battle-start-"));

  try {
    class Scene_Map {}
    class Scene_Battle {}
    const pushed = [];
    const setup = [];
    const game = makeGame(dir, {
      Scene_Map,
      Scene_Battle,
      SceneManager: {
        _scene: new Scene_Map(),
        push: (scene) => pushed.push(scene),
      },
      BattleManager: {
        setup: (...args) => setup.push(args),
      },
      $dataTroops: [
        null,
        { id: 1, name: "Goblins", members: [{ enemyId: 1 }] },
      ],
      $gameMap: {
        mapId: () => 1,
        events: () => [],
        isEventRunning: () => false,
      },
      $gamePlayer: {
        isTransferring: () => false,
        makeEncounterCount() {},
      },
      $gameMessage: { isBusy: () => false },
      $dataEnemies: [null, { battlerName: "MissingEnemy" }],
      $gameParty: { members: () => [] },
      $gameSystem: {
        isSideView: () => false,
        battleback1Name: () => "",
        battleback2Name: () => "",
      },
    });

    assert.deepEqual(startTroopBattle(game, 1), { ok: true, reason: "ok" });
    assert.equal(setup.length, 1);
    assert.equal(pushed[0], Scene_Battle);
    assert.ok(
      game.ImageManager._cache["img/enemies/MissingEnemy.png"] instanceof
        FakeBitmap,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
