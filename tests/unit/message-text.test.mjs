import test from "node:test";
import assert from "node:assert/strict";

import {
  decodeMessage,
  messageMetadata,
  playerMessageMetadata,
} from "../../cheat-engine/www/cheat/js/message/MessageText.js";
import { speakerPicture } from "../../cheat-engine/www/cheat/js/message/MessagePictures.js";

function actor(id, name, faceName = "Actor1", faceIndex = 0) {
  return { id, name, faceName, faceIndex };
}

function makeGame(overrides = {}) {
  const actors = [null, actor(1, "Harold"), actor(2, "Theresa", "Actor1", 1)];

  return {
    $dataActors: actors,
    $gameActors: {
      _data: {
        1: {
          name: () => "Harold",
          faceName: () => "Actor1",
          faceIndex: () => 0,
        },
      },
    },
    $gameParty: { _actors: [1, 2] },
    $gameVariables: {
      value: (id) => (id === 1 ? "Alice" : id === 2 ? 42 : 0),
    },
    $dataSystem: { currencyUnit: "G" },
    $gameScreen: {
      maxPictures: () => 100,
      picture: () => null,
    },
    ...overrides,
  };
}

test("decodeMessage：变量、角色、队伍、货币与控制符", () => {
  const game = makeGame();
  const decoded = decodeMessage(
    game,
    "\\V[1] met \\N[2] and \\P[1]. \\G\\C[2]Hi\\C[0] \\I[5]",
  );

  assert.equal(decoded.text, "Alice met Theresa and Harold. GHi [icon 5]");
  assert.equal(decoded.speaker, "");
  assert.equal(decoded.isHeading, false);
});

test("decodeMessage：说话人标签与脸图", () => {
  const game = makeGame();
  const decoded = decodeMessage(game, "\\N<Bob>\\AF[2]Hello");

  assert.equal(decoded.text, "Hello");
  assert.equal(decoded.speaker, "Bob");
  assert.deepEqual(decoded.face, { faceName: "Actor1", faceIndex: 1 });
});

test("decodeMessage：队伍脸图与 rendered 模式", () => {
  const game = makeGame();
  const decoded = decodeMessage(game, "\\PF[2]Text");

  assert.deepEqual(decoded.face, { faceName: "Actor1", faceIndex: 1 });

  const rendered = decodeMessage(game, "\\V[1] literal \\\\ slash", true);
  assert.equal(rendered.text, "\\V[1] literal \\\\ slash");
});

test("decodeMessage：Termina 图标标题能解析出唯一角色名", () => {
  const game = makeGame();
  const decoded = decodeMessage(
    game,
    "\x1b>\x1bI[3]\x1b}arold\x1b{\x1b<\nHello",
  );

  assert.equal(decoded.isHeading, true);
  assert.equal(decoded.speaker, "Harold");
  assert.equal(decoded.speakerIcon, 0);
  assert.equal(decoded.text, "Hello");
});

test("decodeMessage：常见插件转义码", () => {
  const game = makeGame();
  const decoded = decodeMessage(
    game,
    "\\ActorName[2] \\Var[2] \\PartyName[1] \\Currency \\Face[Custom,3]\\Icon[7]Hi",
  );

  assert.equal(decoded.text, "Theresa 42 Harold G [icon 7]Hi");
  assert.deepEqual(decoded.face, { faceName: "Custom", faceIndex: 3 });
});

test("decodeMessage：插件转义码缺少数据时保留原文", () => {
  const decoded = decodeMessage(
    {
      $dataActors: [],
      $gameActors: { _data: [] },
      $gameParty: { _actors: [] },
    },
    "\\ActorName[9] \\Var[9] \\PartyName[9] \\Currency \\Face[OnlyName]",
  );

  assert.equal(decoded.text, "\\ActorName[9] \\Var[9] \\PartyName[9] G ");
  assert.deepEqual(decoded.face, { faceName: "OnlyName", faceIndex: 0 });
});

test("decodeMessage：插件转义码读取静态角色与货币", () => {
  const decoded = decodeMessage(
    {
      $dataActors: [null, { name: "Static" }],
      $gameActors: { _data: [] },
      $gameParty: { _actors: [] },
      $gameVariables: { value: () => 0 },
      $dataSystem: { currencyUnit: "¥" },
    },
    "\\ActorName[1]\\Var[1]\\Currency",
  );

  assert.equal(decoded.text, "Static0¥");
});

test("decodeMessage：YEP 名称 / 图标名称与 GALV pop 控制符", () => {
  const game = makeGame({
    $dataItems: [
      null,
      { name: "Potion", iconIndex: 12 },
      { name: "", iconIndex: 0 },
    ],
    $dataWeapons: [null, { name: "Sword", iconIndex: 97 }],
    $dataArmors: [null, { name: "Shield", iconIndex: 0 }],
    $dataSkills: [null, { name: "Fire", iconIndex: 5 }],
    $dataStates: [null, { name: "Poison", iconIndex: 0 }],
    $dataClasses: [null, { name: "Hero" }],
  });
  const decoded = decodeMessage(
    game,
    "\\pop[-1]\\c[1]\\ii[1] / \\iw[1] / \\ia[1] / \\is[1] / \\it[1] / " +
      "\\ni[1] / \\nw[1] / \\na[1] / \\ns[1] / \\nt[1] / \\nc[1] / \\ii[99]",
  );

  assert.equal(
    decoded.text,
    "[icon 12]Potion / [icon 97]Sword / Shield / [icon 5]Fire / Poison / " +
      "Potion / Sword / Shield / Fire / Poison / Hero / \\ii[99]",
  );

  const emptyName = decodeMessage(game, "\\ii[2]\\ni[2]");
  assert.equal(emptyName.text, "\\ii[2]\\ni[2]");
});

test("decodeMessage：rendered 模式忽略 pop 与字体切换控制符", () => {
  const decoded = decodeMessage(
    makeGame(),
    "\x1bPOP[-1]\x1bC[1]Hi\x1bFB\x1bFIX\x1bFR",
    true,
  );

  assert.equal(decoded.text, "HiX");
});

test("decodeMessage：未知控制符保留为文本，不执行脚本", () => {
  const game = makeGame();
  const decoded = decodeMessage(game, "\\X[999] \\{ \\} \\$ text");

  assert.equal(decoded.text, "\\X[999]    text");
});

test("messageMetadata：显式名字优先，并能匹配唯一角色", () => {
  const game = makeGame();
  const queue = { _speakerName: "", _faceName: "", _faceIndex: 0 };
  const decoded = decodeMessage(game, "hello");
  const metadata = messageMetadata(game, queue, decoded, null, "Harold");

  assert.equal(metadata.speaker, "Harold");
  assert.equal(metadata.actorId, 1);
  assert.equal(metadata.faceName, "Actor1");
  assert.equal(metadata.faceIndex, 0);
});

test("messageMetadata：没有名字时从脸图反推唯一角色", () => {
  const game = makeGame();
  const queue = { _speakerName: "", _faceName: "Actor1", _faceIndex: 1 };
  const decoded = decodeMessage(game, "hello");
  const metadata = messageMetadata(game, queue, decoded, null);

  assert.equal(metadata.speaker, "Theresa");
  assert.equal(metadata.actorId, 2);
});

test("messageMetadata：沿用上一条说话人与图标", () => {
  const game = makeGame();
  const queue = { _speakerName: "", _faceName: "", _faceIndex: 0 };
  const decoded = decodeMessage(game, "hello");
  const previous = { speaker: "Bob", speakerIcon: 7 };
  const metadata = messageMetadata(game, queue, decoded, previous);

  assert.equal(metadata.speaker, "Bob");
  assert.equal(metadata.speakerIcon, 7);
});

test("playerMessageMetadata：取队伍第一名角色", () => {
  const game = makeGame();
  const metadata = playerMessageMetadata(game);

  assert.equal(metadata.speaker, "Harold");
  assert.equal(metadata.actorId, 1);
});

test("speakerPicture：只匹配 portrait/bust/face 目录下的唯一图片", () => {
  const pictures = [
    null,
    { name: () => "Portraits/Sam", opacity: () => 255 },
    { name: () => "Pictures/Map", opacity: () => 255 },
    { name: () => "Portraits/Sam", opacity: () => 255 },
  ];
  const game = makeGame({
    $gameScreen: {
      maxPictures: () => 3,
      picture: (id) => pictures[id] || null,
    },
  });

  assert.equal(speakerPicture(game, "Sam"), "Portraits/Sam");
  assert.equal(speakerPicture(game, "Map"), "");
  assert.equal(speakerPicture(game, ""), "");
});
