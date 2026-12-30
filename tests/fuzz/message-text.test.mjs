import test from "node:test";
import assert from "node:assert/strict";

import { decodeMessage } from "../../cheat-engine/www/cheat/js/message/MessageText.js";
import { parseMessageTextParts } from "../../cheat-engine/www/cheat/js/message/MessageParts.js";
import { genJsonValue, genString, runFuzz } from "./harness.mjs";

function makeGame(variableText = "") {
  return {
    $dataActors: [null, { name: "Harold", faceName: "Actor1", faceIndex: 0 }],
    $gameActors: {
      _data: {
        1: {
          name: () => "Harold",
          faceName: () => "Actor1",
          faceIndex: () => 0,
        },
        2: {
          name: () => "Theresa",
          faceName: () => "Actor1",
          faceIndex: () => 1,
        },
      },
    },
    $gameParty: { _actors: [1, 2] },
    $gameVariables: {
      value: (id) => (Number(id) === 1 ? variableText : id === 2 ? 42 : 0),
    },
    $dataSystem: { currencyUnit: "G" },
    $dataItems: [null, { name: "Potion", iconIndex: 1 }],
    $dataWeapons: [null, { name: "Sword", iconIndex: 2 }],
    $dataArmors: [null, { name: "Shield", iconIndex: 3 }],
    $dataSkills: [null, { name: "Fire", iconIndex: 4 }],
    $dataStates: [null, { name: "Poison", iconIndex: 5 }],
    $dataClasses: [null, { name: "Hero" }],
    $dataEnemies: [null, { name: "Slime" }],
    $dataTroops: [null, { name: "Goblins" }],
    $gameScreen: {
      maxPictures: () => 100,
      picture: () => null,
    },
  };
}

test(
  "fuzz: decodeMessage 对任意控制码与畸形文本不崩溃",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "message-decode",
      gen: (rng) => ({
        raw: rng.bool(0.8)
          ? genString(rng, { maxLength: 100 })
          : genJsonValue(rng, { maxDepth: 2, extras: true }),
        rendered: rng.bool(),
        variableText: rng.bool(0.4) ? genString(rng, { maxLength: 40 }) : "",
      }),
      check: ({ raw, rendered, variableText }) => {
        const decoded = decodeMessage(makeGame(variableText), raw, rendered);

        assert.equal(typeof decoded.text, "string");
        assert.equal(typeof decoded.speaker, "string");
        assert.equal(typeof decoded.speakerDisplay, "string");
        assert.equal(typeof decoded.speakerIcon, "number");
        assert.equal(typeof decoded.isHeading, "boolean");
        assert.ok(decoded.face === null || typeof decoded.face === "object");

        if (decoded.face) {
          assert.equal(typeof decoded.face.faceName, "string");
          assert.equal(typeof decoded.face.faceIndex, "number");
        }

        // 同一输入重复解码结果稳定。
        const again = decodeMessage(makeGame(variableText), raw, rendered);
        assert.deepEqual(again, decoded);
      },
    });
  },
);

test("fuzz: parseMessageTextParts 无损还原原始文本", { timeout: 30000 }, () => {
  runFuzz({
    name: "message-text-parts",
    gen: (rng) =>
      rng.bool(0.85)
        ? genString(rng, { maxLength: 120 })
        : genJsonValue(rng, { maxDepth: 2, extras: true }),
    check: (value) => {
      const parts = parseMessageTextParts(value);

      assert.ok(Array.isArray(parts));

      let rebuilt = "";

      for (const part of parts) {
        if (part.icon !== undefined) {
          assert.equal(typeof part.icon, "number");
          assert.ok(part.icon >= 0);
          rebuilt += `[icon ${part.icon}]`;
        } else {
          assert.equal(typeof part.text, "string");
          rebuilt += part.text;
        }
      }

      assert.equal(rebuilt, String(value || ""));
    },
  });
});
