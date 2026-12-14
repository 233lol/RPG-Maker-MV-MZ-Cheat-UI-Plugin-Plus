import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  ENGINE_GLOBALS,
  installOpenerProxies,
} from "../../cheat-engine/www/cheat/init/OpenerGlobals.js";

afterEach(() => {
  delete globalThis.window;
});

test("ENGINE_GLOBALS 覆盖真实地图渲染需要的 Tilemap / ImageManager / 数据表", () => {
  for (const name of [
    "Tilemap",
    "ImageManager",
    "$gameMap",
    "$gamePlayer",
    "$dataMap",
    "$dataTilesets",
    "Graphics",
    "KCDev",
  ]) {
    assert.ok(ENGINE_GLOBALS.includes(name), `缺少全局代理 ${name}`);
  }
});

test("installOpenerProxies：读走游戏窗口，写回游戏窗口", () => {
  const Tilemap = class {};
  const opener = {
    Tilemap,
    $gameMap: { mapId: () => 1 },
    ImageManager: { loadTileset() {} },
  };

  globalThis.window = {};
  installOpenerProxies(opener);

  assert.equal(globalThis.window.Tilemap, Tilemap);
  assert.equal(globalThis.window.$gameMap, opener.$gameMap);
  assert.equal(globalThis.window.ImageManager, opener.ImageManager);

  const replacement = class {};
  globalThis.window.Tilemap = replacement;
  assert.equal(opener.Tilemap, replacement);
});

test("installOpenerProxies：不覆盖子窗口已有的全局", () => {
  const own = { local: true };

  globalThis.window = { Tilemap: own };
  installOpenerProxies({ Tilemap: class {} });

  assert.equal(globalThis.window.Tilemap, own);
});
