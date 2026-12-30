import assert from "node:assert/strict";

// 真实测试游戏专属回归：
// - 真实插件脚本全部加载
// - 标题图片 / BGM 能通过引擎加载（MZ 还会走真实加密资源解密）
// - 真实插件改写过的菜单场景能打开并返回地图
//
// 这些用例不依赖特定游戏的素材名，全部从 $dataSystem / $plugins 动态读取。
export function registerRealGame({ test, page }) {
  test("真实游戏插件 / 图片 / 音频资源加载（含加密资源）", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const fs = require("fs");
      const path = require("path");

      const enabledPlugins = ($plugins || [])
        .filter((plugin) => plugin && plugin.status && plugin.name)
        .map((plugin) => plugin.name);
      const loadedScripts = Array.isArray(PluginManager?._scripts)
        ? PluginManager._scripts.slice()
        : [];
      const missingPlugins = enabledPlugins.filter(
        (name) => !loadedScripts.includes(name),
      );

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

      const titleImageName = String($dataSystem.title1Name || "");
      const titleBgm = $dataSystem.titleBgm || {};
      const titleBgmName = String(titleBgm.name || "");

      if (!titleImageName || !titleBgmName) {
        throw new Error("测试游戏没有标题图片或标题 BGM");
      }

      // NW.js 下页面地址是 chrome-extension://，不能从 document.baseURI 取磁盘路径；
      // 与 SettingsPath 一致，用 nw.App.startPath 作为游戏根目录。
      const appRoot =
        typeof nw !== "undefined" &&
        nw &&
        nw.App &&
        typeof nw.App.startPath === "string" &&
        nw.App.startPath.length > 0
          ? nw.App.startPath
          : process.cwd();
      const webRoot = path.join(
        appRoot,
        Utils.RPGMAKER_NAME === "MV" ? "www" : "",
      );
      const localPath = (relative) => path.join(webRoot, relative);
      const findEncryptedAsset = (directory, baseName, extensions) => {
        for (const extension of extensions) {
          const relative = `${directory}/${baseName}${extension}`;

          if (fs.existsSync(localPath(relative))) {
            return relative;
          }
        }

        return null;
      };
      const decryptBuffer = (buffer) => {
        if (
          typeof Utils !== "undefined" &&
          typeof Utils.decryptArrayBuffer === "function"
        ) {
          return Utils.decryptArrayBuffer(buffer);
        }

        if (
          typeof Decrypter !== "undefined" &&
          typeof Decrypter.decryptArrayBuffer === "function"
        ) {
          return Decrypter.decryptArrayBuffer(buffer);
        }

        return null;
      };
      const magicOf = (buffer) => {
        if (!buffer) return "";
        return Array.from(
          new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength)),
        )
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join(" ");
      };
      const inspectEncryptedFile = (relative) => {
        try {
          const raw = fs.readFileSync(localPath(relative));
          const decrypted = decryptBuffer(
            raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
          );

          return decrypted
            ? { size: decrypted.byteLength, magic: magicOf(decrypted) }
            : { error: "没有可用的解密函数" };
        } catch (error) {
          return {
            error: String(error && error.message ? error.message : error),
          };
        }
      };

      // 1. 标题图片：ImageManager 会根据游戏加密标记走透明解密路径。
      const image = ImageManager.loadTitle1(titleImageName);
      const imageSettled = await api.waitFor(
        () => image.isReady() || image.isError(),
        15000,
        100,
      );
      const imageInfo = {
        name: titleImageName,
        settled: !!imageSettled,
        ready: image.isReady(),
        error: image.isError(),
        width: image.width,
        height: image.height,
        encrypted: hasEncryptedImages,
        encryptedFile: null,
        decrypted: null,
      };

      if (hasEncryptedImages) {
        const relative = findEncryptedAsset("img/titles1", titleImageName, [
          ".png_",
          ".rpgmvp",
          ".jpg_",
        ]);
        imageInfo.encryptedFile = relative;
        if (relative) imageInfo.decrypted = inspectEncryptedFile(relative);
      }

      // 2. 标题 BGM：playBgm 在 MZ 会先解密再交给 WebAudio 解码。
      const savedBgm =
        typeof AudioManager.saveBgm === "function"
          ? AudioManager.saveBgm()
          : null;
      let audioInfo = { name: titleBgmName, encrypted: hasEncryptedAudio };

      try {
        AudioManager.stopBgm();
        AudioManager.playBgm({
          ...titleBgm,
          name: titleBgmName,
          volume: 0,
          pitch: 100,
          pan: 0,
        });
        const audioBuffer = AudioManager._bgmBuffer || null;

        if (!audioBuffer) {
          audioInfo = { ...audioInfo, missingBuffer: true };
        } else {
          const audioSettled = await api.waitFor(
            () => audioBuffer.isReady() || audioBuffer.isError(),
            15000,
            100,
          );

          audioInfo = {
            ...audioInfo,
            settled: !!audioSettled,
            ready: audioBuffer.isReady(),
            error: audioBuffer.isError(),
            totalTime: Number(audioBuffer._totalTime) || 0,
            encryptedFile: null,
            decrypted: null,
          };

          if (hasEncryptedAudio) {
            const extension =
              typeof AudioManager.audioFileExt === "function"
                ? AudioManager.audioFileExt()
                : ".ogg";
            const candidates = [".ogg_", ".m4a_", ".mp3_", ".wav_"];

            if (
              typeof Decrypter !== "undefined" &&
              typeof Decrypter.extToEncryptExt === "function"
            ) {
              candidates.unshift(Decrypter.extToEncryptExt(extension));
            }

            candidates.unshift(`${extension}_`);
            const relative = findEncryptedAsset("audio/bgm", titleBgmName, [
              ...new Set(candidates),
            ]);
            audioInfo.encryptedFile = relative;
            if (relative) audioInfo.decrypted = inspectEncryptedFile(relative);
          }

          try {
            audioBuffer.destroy();
          } catch (error) {
            // 已经销毁 / 没有播放时可能抛错
          }
        }
      } finally {
        try {
          AudioManager.stopBgm();
          if (savedBgm && savedBgm.name) {
            AudioManager.replayBgm(savedBgm);
          }
        } catch (error) {
          // 恢复原 BGM 失败不应影响资源加载断言
        }
      }

      return {
        enabledPlugins,
        loadedCount: loadedScripts.length,
        missingPlugins,
        image: imageInfo,
        audio: audioInfo,
        hasEncryptedImages,
        hasEncryptedAudio,
      };
    });

    assert.ok(result.enabledPlugins.length > 0, "真实游戏没有启用任何插件");
    assert.ok(result.loadedCount > 0, "插件脚本没有加载");
    assert.deepEqual(
      result.missingPlugins,
      [],
      `启用的插件没有全部加载: ${result.missingPlugins.join(", ")}`,
    );

    assert.equal(result.image.settled, true, "标题图片 15 秒内没有加载完成");
    assert.equal(result.image.error, false, "标题图片加载失败");
    assert.equal(result.image.ready, true, "标题图片没有就绪");
    assert.ok(
      result.image.width > 0 && result.image.height > 0,
      `标题图片尺寸异常: ${result.image.width}x${result.image.height}`,
    );

    if (result.hasEncryptedImages) {
      assert.ok(
        result.image.encryptedFile,
        "游戏声明图片加密，但没有找到标题图片的加密文件",
      );
      assert.equal(
        result.image.decrypted?.error,
        undefined,
        `加密图片解密失败: ${result.image.decrypted?.error}`,
      );
      assert.ok(result.image.decrypted?.size > 0, "加密图片解密后数据为空");
      assert.match(
        result.image.decrypted.magic,
        /^(89 50 4e 47|ff d8 ff)/,
        `加密图片解密后不是有效图片 (${result.image.decrypted.magic})`,
      );
    }

    assert.equal(result.audio.settled, true, "标题 BGM 15 秒内没有加载完成");
    assert.equal(result.audio.missingBuffer, undefined, "没有创建 BGM 缓冲");
    assert.equal(result.audio.error, false, "标题 BGM 加载失败");
    assert.equal(result.audio.ready, true, "标题 BGM 没有就绪");
    assert.ok(result.audio.totalTime > 0, "标题 BGM 解码后时长为 0");

    if (result.hasEncryptedAudio) {
      assert.ok(
        result.audio.encryptedFile,
        "游戏声明音频加密，但没有找到标题 BGM 的加密文件",
      );
      assert.equal(
        result.audio.decrypted?.error,
        undefined,
        `加密音频解密失败: ${result.audio.decrypted?.error}`,
      );
      assert.ok(result.audio.decrypted?.size > 0, "加密音频解密后数据为空");
      assert.match(
        result.audio.decrypted.magic,
        /^(4f 67 67 53|52 49 46 46|49 44 33|66 4c 61 43)/,
        `加密音频解密后不是有效音频 (${result.audio.decrypted.magic})`,
      );
    }
  });

  test("真实游戏菜单 / 物品 / 技能 / 设置 / 状态 / 装备场景可正常打开并返回地图", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const originalMapId = $gameMap.mapId();
      const scenes = [
        ["Scene_Menu", "主菜单"],
        ["Scene_Item", "物品"],
        ["Scene_Skill", "技能"],
        ["Scene_Options", "设置"],
        ["Scene_Status", "状态"],
        ["Scene_Equip", "装备"],
      ];
      const outcome = { scenes: {}, mapSettled: false };

      // 无头窗口的 rAF 可能被节流，地图的开场淡入会停在半路，Scene_Map
      // 因此一直处于 isBusy()，SceneManager.changeScene() 会拒绝切换。
      // 测试只验证真实场景能否创建 / 启动，直接结束当前场景的淡入等待。
      const clearBusyState = () => {
        const scene = SceneManager._scene;

        if (!scene) return;

        if (typeof scene._fadeDuration === "number") {
          scene._fadeDuration = 0;
        }
        if (typeof scene._waitCount === "number") {
          scene._waitCount = 0;
        }
        if (typeof scene._encounterEffectDuration === "number") {
          scene._encounterEffectDuration = 0;
        }

        const messageWindow = scene._messageWindow;

        if (
          messageWindow &&
          typeof messageWindow.isClosing === "function" &&
          typeof messageWindow.close === "function" &&
          messageWindow.isClosing()
        ) {
          messageWindow.close();
        }
      };

      const pumpScene = async (SceneClass, name) => {
        const errors = [];

        try {
          SceneManager._nextScene = null;
          clearBusyState();
          SceneManager.goto(SceneClass);
        } catch (error) {
          errors.push(String(error && error.message ? error.message : error));
          return { reached: false, errors };
        }

        const reached = await api.waitFor(
          () => {
            try {
              if (SceneManager._nextScene) {
                clearBusyState();
                SceneManager.changeScene();
              }

              const scene = SceneManager._scene;

              if (
                scene &&
                scene.constructor?.name === name &&
                !SceneManager._sceneStarted &&
                typeof scene.start === "function"
              ) {
                try {
                  scene.start();
                } catch (error) {
                  errors.push(
                    String(error && error.message ? error.message : error),
                  );
                }
                SceneManager._sceneStarted = true;
              }

              if (SceneManager._scene?.constructor?.name === name) {
                for (let frame = 0; frame < 3; frame++) {
                  SceneManager.updateMain();
                }
              }
            } catch (error) {
              errors.push(
                String(error && error.message ? error.message : error),
              );
            }

            return SceneManager._scene?.constructor?.name === name
              ? true
              : null;
          },
          6000,
          50,
        );

        return { reached: !!reached, errors: errors.slice(0, 5) };
      };

      try {
        for (const [name, label] of scenes) {
          const SceneClass = window[name];

          if (typeof SceneClass !== "function") {
            outcome.scenes[name] = {
              label,
              reached: false,
              errors: ["场景类不存在"],
            };
            continue;
          }

          outcome.scenes[name] = {
            label,
            ...(await pumpScene(SceneClass, name)),
          };
        }
      } finally {
        try {
          SceneManager._nextScene = null;
          clearBusyState();
          SceneManager.goto(Scene_Map);
        } catch (error) {
          outcome.returnError = String(
            error && error.message ? error.message : error,
          );
        }

        outcome.mapSettled = await api.settleMapScene(15000);
      }

      outcome.currentScene = SceneManager._scene?.constructor?.name || "";
      outcome.mapId = $gameMap?.mapId?.() ?? 0;
      outcome.originalMapId = originalMapId;

      return outcome;
    });

    for (const [name, scene] of Object.entries(result.scenes)) {
      assert.equal(
        scene.reached,
        true,
        `${scene.label || name} (${name}) 没有打开`,
      );
      assert.deepEqual(
        scene.errors,
        [],
        `${scene.label || name} (${name}) 打开 / 运行时报错: ${scene.errors.join("\n")}`,
      );
    }

    assert.equal(
      result.returnError,
      undefined,
      `返回地图失败: ${result.returnError}`,
    );
    assert.equal(result.mapSettled, true, "场景测试后地图场景没有恢复");
    assert.equal(
      result.currentScene,
      "Scene_Map",
      "场景测试后没有回到地图场景",
    );
    assert.equal(
      result.mapId,
      result.originalMapId,
      "场景测试后当前地图发生了变化",
    );
  });

  test("真实游戏行走图素材（含 $ 单角色图）按正确网格取帧", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const fs = require("fs");
      const path = require("path");
      const base = new URL("cheat/", document.baseURI).href;
      const characters = await import(
        new URL("js/map/MapCharacters.js", base).href
      );
      const appRoot =
        typeof nw !== "undefined" && nw.App && nw.App.startPath
          ? nw.App.startPath
          : process.cwd();
      const webRoot = path.join(
        appRoot,
        Utils.RPGMAKER_NAME === "MV" ? "www" : "",
      );
      const names = fs
        .readdirSync(path.join(webRoot, "img", "characters"))
        .filter((entry) => /\.(png|png_|rpgmvp)$/i.test(entry))
        .map((entry) => entry.replace(/\.(png|png_|rpgmvp)$/i, ""));
      const bigName = names.find((name) => /^[!$]*\$/.test(name)) || "";
      const normalName =
        names.find((name) => !/^[!$]*\$/.test(name) && name) || "";
      const inspect = async (name) => {
        if (!name) {
          return null;
        }

        const marker = {
          characterName: name,
          characterHue: 0,
          characterIndex: 5,
          direction: 4,
          pattern: 2,
        };
        const sprite = await api.waitFor(
          () => characters.characterSprite(window, marker),
          8000,
          100,
        );

        if (!sprite) {
          return { name, loaded: false };
        }

        const width = Number(sprite.image.width) || 0;
        const height = Number(sprite.image.height) || 0;

        return {
          name,
          loaded: true,
          width,
          height,
          sx: sprite.sx,
          sy: sprite.sy,
          sw: sprite.sw,
          sh: sprite.sh,
        };
      };

      return {
        big: await inspect(bigName),
        normal: await inspect(normalName),
      };
    });

    const check = (entry, expectedColumns, expectedRows) => {
      if (!entry) {
        return;
      }

      assert.equal(entry.loaded, true, `真实行走图 ${entry.name} 没有加载`);
      assert.ok(entry.width > 0 && entry.height > 0, "行走图尺寸异常");
      assert.ok(
        Math.abs(entry.sw - entry.width / expectedColumns) < 0.01,
        `${entry.name} 帧宽不匹配`,
      );
      assert.ok(
        Math.abs(entry.sh - entry.height / expectedRows) < 0.01,
        `${entry.name} 帧高不匹配`,
      );
      assert.ok(
        entry.sx >= -0.01 && entry.sx + entry.sw <= entry.width + 0.01,
        `${entry.name} 帧横向越界`,
      );
      assert.ok(
        entry.sy >= -0.01 && entry.sy + entry.sh <= entry.height + 0.01,
        `${entry.name} 帧纵向越界`,
      );
    };

    check(result.big, 3, 4);
    check(result.normal, 12, 8);
  });

  test("真实游戏消息控制符可解码为道具 / 武器名称", async () => {
    const result = await page.evaluate(async () => {
      const base = new URL("cheat/", document.baseURI).href;
      const { decodeMessage } = await import(
        new URL("js/message/MessageText.js", base).href
      );
      const item = ($dataItems || []).find(
        (row) => row && row.name && row.iconIndex > 0,
      );
      const weapon = ($dataWeapons || []).find((row) => row && row.name);
      const actor = $gameParty.members()[0] || null;
      const classId = Number(actor && actor._classId) || 0;
      const selfClass = classId && $dataClasses ? $dataClasses[classId] : null;
      const enemy = ($dataEnemies || []).find(
        (row) => row && row.name && row.id > 0,
      );
      const actorFace = actor ? String(actor.faceName() || "") : "";
      const raw = [
        "\\pop[-1]\\c[1]\\FontChange<Arial>\\HexColor<#fff>You received",
        item ? `\\ii[${item.id}]` : "",
        weapon ? `\\iw[${weapon.id}]` : "",
        item ? `\\ItemName[${item.id}]` : "",
        selfClass ? `\\ClassName[${classId}]` : "",
        enemy ? `\\NE[${enemy.id}] \\EnemyName[${enemy.id}]` : "",
        actor ? `\\ActorFace[${actor.actorId()}]` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const decoded = decodeMessage(window, raw);

      return {
        text: decoded.text,
        itemName: item ? String(item.name) : "",
        weaponName: weapon ? String(weapon.name) : "",
        className: selfClass ? String(selfClass.name) : "",
        enemyName: enemy ? String(enemy.name) : "",
        actorFace,
        decodedFace: decoded.face ? decoded.face.faceName : "",
      };
    });

    assert.match(result.text, /^You received/, "真实消息文本没有正确解码");
    assert.doesNotMatch(
      result.text,
      /\\\\?(?:pop|ii|iw|c|FontChange|HexColor|ItemName|ClassName|NE|EnemyName|ActorFace)\[/i,
    );
    assert.ok(
      !result.itemName ||
        (result.text.includes(result.itemName) &&
          result.text.includes(`[icon`)),
      `消息中的 \\ii / \\ItemName 没有替换为真实道具名称: ${result.text}`,
    );
    assert.ok(
      !result.weaponName || result.text.includes(result.weaponName),
      `消息中的 \\iw 没有替换为真实武器名称: ${result.text}`,
    );
    assert.ok(
      !result.className || result.text.includes(result.className),
      `消息中的 \\ClassName 没有替换为真实职业名称: ${result.text}`,
    );
    assert.ok(
      !result.enemyName || result.text.includes(result.enemyName),
      `消息中的 \\NE / \\EnemyName 没有替换为真实敌人名称: ${result.text}`,
    );
    assert.ok(
      !result.actorFace || result.decodedFace === result.actorFace,
      `消息中的 \\ActorFace 没有替换为真实角色脸图: ${result.decodedFace}`,
    );
  });

  test("真实游戏素材矩阵：脸图 / 行走图 / 敌人图 / 战斗背景 / 视差 / 动画 / 图块 / 加密资源", async () => {
    const result = await page.evaluate(async () => {
      const api = window.__cheatTest;
      const base = new URL("cheat/", document.baseURI).href;
      const fs = require("fs");
      const path = require("path");
      const { clearOptionalAssetCache, loadOptionalAssetBitmap } = await import(
        new URL("js/assets/OptionalBitmap.js", base).href
      );

      clearOptionalAssetCache();

      const appRoot =
        typeof nw !== "undefined" && nw.App && nw.App.startPath
          ? nw.App.startPath
          : process.cwd();
      const webRoot = path.join(
        appRoot,
        Utils.RPGMAKER_NAME === "MV" ? "www" : "",
      );
      const dataDir = path.join(webRoot, "data");
      const imgDir = path.join(webRoot, "img");
      const readData = (name) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
        } catch (error) {
          return [];
        }
      };
      const mapFiles = fs.existsSync(dataDir)
        ? fs.readdirSync(dataDir).filter((name) => /^Map\d+\.json$/.test(name))
        : [];
      const maps = mapFiles.map((name) => readData(name)).filter(Boolean);
      const actors = readData("Actors.json");
      const enemies = readData("Enemies.json");
      const tilesets = readData("Tilesets.json");
      const animations = readData("Animations.json");
      const system = $dataSystem || {};
      const hasEncryptedImages =
        typeof Utils !== "undefined" &&
        typeof Utils.hasEncryptedImages === "function"
          ? !!Utils.hasEncryptedImages()
          : !!(
              typeof Decrypter !== "undefined" && Decrypter.hasEncryptedImages
            );
      const extensions = [".png", ".png_", ".rpgmvp"];
      const fileCache = new Map();
      const findAsset = (folder, name) => {
        if (!name) return null;
        const cacheKey = `${folder}:${name}`;
        if (fileCache.has(cacheKey)) return fileCache.get(cacheKey);

        for (const extension of extensions) {
          const relative = `img/${folder}/${name}${extension}`;
          const full = path.join(webRoot, relative);

          if (fs.existsSync(full)) {
            const info = {
              folder,
              name,
              relative,
              full,
              encrypted: extension !== ".png",
            };
            fileCache.set(cacheKey, info);
            return info;
          }
        }

        fileCache.set(cacheKey, null);
        return null;
      };
      const listFolderAssets = (folder) => {
        const dir = path.join(imgDir, folder);

        if (!fs.existsSync(dir)) return [];

        return fs
          .readdirSync(dir)
          .filter((file) => /\.(png|png_|rpgmvp)$/i.test(file))
          .map((file) => {
            const extension = extensions.find((ext) =>
              file.toLowerCase().endsWith(ext),
            );
            const name = file.slice(0, file.length - extension.length);

            return {
              folder,
              name,
              relative: `img/${folder}/${file}`,
              full: path.join(dir, file),
              encrypted: extension !== ".png",
            };
          });
      };
      const uniq = (values) => [...new Set(values.filter(Boolean))];
      const sideView =
        typeof $gameSystem?.isSideView === "function"
          ? $gameSystem.isSideView()
          : !!system.optSideView;
      const enemyFolder = sideView ? "sv_enemies" : "enemies";
      const mapEventCharacters = maps.flatMap((map) =>
        Object.values(map.events || {}).flatMap((event) =>
          event && Array.isArray(event.pages)
            ? event.pages.map((page) => page?.image?.characterName)
            : [],
        ),
      );
      const specs = [
        {
          key: "face",
          folder: "faces",
          loader: "loadFace",
          names: actors.filter((a) => a && a.id > 0).map((a) => a.faceName),
        },
        {
          key: "character",
          folder: "characters",
          loader: "loadCharacter",
          names: [
            ...actors.filter((a) => a && a.id > 0).map((a) => a.characterName),
            ...mapEventCharacters,
          ],
        },
        {
          key: "enemy",
          folder: enemyFolder,
          loader: sideView ? "loadSvEnemy" : "loadEnemy",
          names: enemies.filter((e) => e && e.id > 0).map((e) => e.battlerName),
        },
        {
          key: "svActor",
          folder: "sv_actors",
          loader: "loadSvActor",
          names: actors.filter((a) => a && a.id > 0).map((a) => a.battlerName),
        },
        {
          key: "battleback1",
          folder: "battlebacks1",
          loader: "loadBattleback1",
          names: [
            system.battleback1Name,
            ...maps.map((map) => map.battleback1Name),
          ],
        },
        {
          key: "battleback2",
          folder: "battlebacks2",
          loader: "loadBattleback2",
          names: [
            system.battleback2Name,
            ...maps.map((map) => map.battleback2Name),
          ],
        },
        {
          key: "parallax",
          folder: "parallaxes",
          loader: "loadParallax",
          names: maps.map((map) => map.parallaxName),
        },
        {
          key: "animation",
          folder: "animations",
          loader: "loadAnimation",
          names: animations
            .filter((animation) => animation && animation.id > 0)
            .flatMap((animation) => [
              animation.animation1Name,
              animation.animation2Name,
            ]),
        },
        {
          key: "tileset",
          folder: "tilesets",
          loader: "loadTileset",
          names: tilesets
            .filter((tileset) => tileset && tileset.id > 0)
            .flatMap((tileset) => tileset.tilesetNames || []),
        },
      ];
      const magicOf = (buffer) =>
        buffer
          ? Array.from(
              new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength)),
            )
              .map((byte) => byte.toString(16).padStart(2, "0"))
              .join(" ")
          : "";
      const inspectEncrypted = (asset) => {
        try {
          const raw = fs.readFileSync(asset.full);
          const buffer = raw.buffer.slice(
            raw.byteOffset,
            raw.byteOffset + raw.byteLength,
          );
          const decrypted =
            typeof Utils !== "undefined" &&
            typeof Utils.decryptArrayBuffer === "function"
              ? Utils.decryptArrayBuffer(buffer)
              : typeof Decrypter !== "undefined" &&
                  typeof Decrypter.decryptArrayBuffer === "function"
                ? Decrypter.decryptArrayBuffer(buffer)
                : null;

          return {
            size: decrypted ? decrypted.byteLength : 0,
            magic: magicOf(decrypted),
            error: decrypted ? "" : "没有可用的解密函数",
          };
        } catch (error) {
          return {
            size: 0,
            magic: "",
            error: String(error && error.message ? error.message : error),
          };
        }
      };
      const waitBitmap = async (bitmap) => {
        if (!bitmap) {
          return { loaded: false, error: "no-bitmap", width: 0, height: 0 };
        }

        const settled = await api.waitFor(
          () => bitmap.isReady() || bitmap.isError(),
          12000,
          80,
        );
        return {
          loaded: !!settled && !!bitmap.isReady(),
          error: !!bitmap.isError(),
          width: Number(bitmap.width) || 0,
          height: Number(bitmap.height) || 0,
        };
      };

      const categories = {};
      const samples = [];
      const optional = {};

      for (const spec of specs) {
        const referenced = [];
        for (const name of uniq(spec.names)) {
          const asset = findAsset(spec.folder, name);
          if (asset) referenced.push(asset);
        }

        const seen = new Set();
        const available = (
          referenced.length ? referenced : listFolderAssets(spec.folder)
        ).filter((asset) => {
          if (seen.has(asset.relative)) return false;
          seen.add(asset.relative);
          return true;
        });

        const chosen = available.slice(0, 3);
        const loadedSamples = [];

        for (const asset of chosen) {
          const loader =
            typeof ImageManager !== "undefined"
              ? ImageManager[spec.loader]
              : null;
          const bitmap =
            typeof loader === "function"
              ? loader.call(ImageManager, asset.name, 0)
              : null;
          const image = await waitBitmap(bitmap);
          const encryptedInfo = asset.encrypted
            ? inspectEncrypted(asset)
            : null;
          const sample = {
            category: spec.key,
            name: asset.name,
            relative: asset.relative,
            loader: spec.loader,
            encrypted: asset.encrypted,
            encryptedInfo,
            ...image,
          };
          samples.push(sample);
          loadedSamples.push(sample);
        }

        categories[spec.key] = {
          referenced: referenced.length,
          available: available.length,
          sampled: chosen.length,
          loaded: loadedSamples.filter((sample) => sample.loaded).length,
          encrypted: loadedSamples.filter((sample) => sample.encrypted).length,
          samples: loadedSamples,
        };
      }

      // 统一的可选素材加载器：脸图 / 行走图 / 敌人图（含加密兜底）。
      const firstAsset = (category) => categories[category]?.samples?.[0];
      for (const [category, descriptor] of [
        [
          "face",
          firstAsset("face")
            ? { type: "face", name: firstAsset("face").name, index: 0 }
            : null,
        ],
        [
          "character",
          firstAsset("character")
            ? {
                type: "character",
                name: firstAsset("character").name,
                index: 0,
              }
            : null,
        ],
        [
          "enemy",
          firstAsset("enemy")
            ? {
                type: "enemy",
                name: firstAsset("enemy").name,
                sideView,
                hue: 0,
              }
            : null,
        ],
      ]) {
        if (!descriptor) continue;
        const bitmap = await loadOptionalAssetBitmap(window, descriptor);
        const source = bitmap
          ? bitmap.canvas || bitmap._canvas || bitmap._image || null
          : null;
        optional[category] = {
          name: descriptor.name,
          loaded: !!bitmap,
          width: Number(
            (bitmap && bitmap.width) ||
              (bitmap && bitmap.canvas && bitmap.canvas.width) ||
              (source && source.width) ||
              0,
          ),
          height: Number(
            (bitmap && bitmap.height) ||
              (bitmap && bitmap.canvas && bitmap.canvas.height) ||
              (source && source.height) ||
              0,
          ),
        };
      }

      return {
        engine: Utils.RPGMAKER_NAME,
        hasEncryptedImages,
        sideView,
        categories,
        samples,
        optional,
      };
    });

    const categorySummary = Object.fromEntries(
      Object.entries(result.categories).map(([key, value]) => [
        key,
        {
          referenced: value.referenced,
          available: value.available,
          sampled: value.sampled,
          loaded: value.loaded,
          encrypted: value.encrypted,
        },
      ]),
    );

    for (const [key, value] of Object.entries(result.categories)) {
      if (value.available === 0) continue;
      assert.ok(
        value.sampled > 0,
        `${key} 有 ${value.available} 个素材，但没有取样加载`,
      );
      assert.equal(
        value.loaded,
        value.sampled,
        `${key} 素材加载失败: ${JSON.stringify(categorySummary[key])}`,
      );
    }

    for (const key of [
      "face",
      "character",
      "enemy",
      "battleback1",
      "tileset",
    ]) {
      const value = result.categories[key];
      // 不同测试游戏不一定使用全部素材类别（例如没有脸图的游戏），
      // 只要求游戏中实际存在的类别至少加载成功一个素材。
      if (!value || value.available === 0) continue;
      assert.ok(
        value.loaded > 0,
        `真实游戏缺少可加载的 ${key} 素材: ${JSON.stringify(categorySummary[key])}`,
      );
    }

    for (const sample of result.samples) {
      assert.ok(sample.loaded, `${sample.relative} 没有加载`);
      assert.ok(
        sample.width > 0 && sample.height > 0,
        `${sample.relative} 尺寸异常: ${sample.width}x${sample.height}`,
      );
      if (sample.encrypted && result.hasEncryptedImages) {
        assert.equal(
          sample.encryptedInfo?.error,
          "",
          `${sample.relative} 加密图片解密失败: ${sample.encryptedInfo?.error}`,
        );
        assert.ok(
          sample.encryptedInfo?.size > 0,
          `${sample.relative} 解密后数据为空`,
        );
        assert.match(
          sample.encryptedInfo.magic,
          /^(89 50 4e 47|ff d8)/,
          `${sample.relative} 解密后不是有效图片 (${sample.encryptedInfo.magic})`,
        );
      }
    }

    if (result.hasEncryptedImages) {
      assert.ok(
        result.samples.some((sample) => sample.encrypted),
        "游戏声明图片加密，但素材矩阵没有覆盖到加密文件",
      );
    }

    for (const key of ["face", "character", "enemy"]) {
      if ((result.categories[key]?.available || 0) === 0) continue;
      const value = result.optional[key];
      assert.ok(value, `可选素材加载器没有测试 ${key}`);
      assert.equal(value.loaded, true, `可选素材加载器加载 ${key} 失败`);
      assert.ok(
        value.width > 0 && value.height > 0,
        `可选素材加载器 ${key} 尺寸异常: ${value.width}x${value.height}`,
      );
    }
  });

  test("真实游戏敌人战斗图按侧视 / 正视目录加载", async () => {
    const result = await page.evaluate(async () => {
      const base = new URL("cheat/", document.baseURI).href;
      const { describeGameAsset } = await import(
        new URL("js/assets/GameAsset.js", base).href
      );
      const { loadOptionalAssetBitmap } = await import(
        new URL("js/assets/OptionalBitmap.js", base).href
      );
      const enemy = ($dataEnemies || []).find((row) => row && row.battlerName);

      if (!enemy) {
        throw new Error("测试游戏没有带战斗图的敌人");
      }

      const sideView = $gameSystem.isSideView();
      const descriptor = describeGameAsset(window, "enemy", enemy.id);
      const bitmap = await loadOptionalAssetBitmap(window, descriptor);
      const source = bitmap
        ? bitmap.canvas || bitmap._canvas || bitmap._image || null
        : null;

      return {
        enemyId: enemy.id,
        battlerName: enemy.battlerName,
        sideView,
        descriptor,
        loaded: !!bitmap,
        width: Number(
          (bitmap && bitmap.width) ||
            (bitmap && bitmap.canvas && bitmap.canvas.width) ||
            (source && source.width) ||
            0,
        ),
        height: Number(
          (bitmap && bitmap.height) ||
            (bitmap && bitmap.canvas && bitmap.canvas.height) ||
            (source && source.height) ||
            0,
        ),
      };
    });

    assert.ok(result.enemyId > 0, "没有找到真实的敌人记录");
    assert.ok(result.descriptor, "没有为真实敌人生成素材描述");
    assert.equal(result.descriptor.type, "enemy");
    assert.equal(
      result.descriptor.sideView,
      result.sideView,
      "敌人战斗图描述没有跟随游戏的侧视战斗设置",
    );
    assert.equal(
      result.loaded,
      true,
      `真实敌人战斗图加载失败: ${result.battlerName} (sideView=${result.sideView})`,
    );
    assert.ok(
      result.width > 0 && result.height > 0,
      `真实敌人战斗图尺寸异常: ${result.width}x${result.height}`,
    );
  });
}
