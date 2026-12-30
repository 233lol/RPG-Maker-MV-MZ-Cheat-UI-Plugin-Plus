import test from "node:test";
import assert from "node:assert/strict";

import { SaveBackupCodec } from "../../cheat-engine/www/cheat/js/save-backup/codec.js";
import { SaveBackupMetadata } from "../../cheat-engine/www/cheat/js/save-backup/metadata.js";
import { genJsonValue, genString, runFuzz } from "./harness.mjs";

function quietWarnings(callback) {
  const original = console.warn;
  console.warn = () => {};

  try {
    return callback();
  } finally {
    console.warn = original;
  }
}

function resetCodecCaches(pako, lzString) {
  SaveBackupCodec.pakoCache = pako;
  SaveBackupCodec.lzStringCache = lzString;
}

test(
  "fuzz: decodePayloadText 对任意输入不崩溃且只返回 JSON 文本或 null",
  { timeout: 30000 },
  () => {
    quietWarnings(() => {
      runFuzz({
        name: "save-backup-decode-payload",
        gen: (rng) => ({
          raw: rng.bool(0.5)
            ? genString(rng, { maxLength: 160 })
            : genJsonValue(rng, { maxDepth: 2, extras: true }),
          codec: rng.pick([null, "pako", "lzstring", "base64", "unknown"]),
        }),
        check: ({ raw, codec }) => {
          // 固定缓存，避免每次迭代探测文件系统；同时覆盖两种解码器抛错路径。
          resetCodecCaches(
            {
              inflate() {
                throw new Error("invalid pako data");
              },
            },
            {
              decompressFromBase64() {
                throw new Error("invalid lzstring data");
              },
            },
          );

          const decoded = SaveBackupCodec.decodePayloadText(raw, codec, "fuzz");

          if (decoded !== null) {
            assert.equal(typeof decoded, "string");
            const trimmed = decoded.trimStart();
            assert.ok(
              trimmed.startsWith("{") || trimmed.startsWith("["),
              "解码结果必须是 JSON 对象或数组文本",
            );
          }
        },
      });
    });
  },
);

test(
  "fuzz: encodePayloadText / decodePayloadText base64 往返",
  { timeout: 30000 },
  () => {
    quietWarnings(() => {
      runFuzz({
        name: "save-backup-base64-roundtrip",
        gen: (rng) =>
          JSON.stringify({
            payload: genJsonValue(rng, { maxDepth: 3, extras: false }),
          }),
        check: (jsonText) => {
          resetCodecCaches(null, null);

          const encoded = SaveBackupCodec.encodePayloadText(jsonText, "base64");

          assert.equal(typeof encoded, "string");
          const decoded = SaveBackupCodec.decodePayloadText(
            encoded,
            "base64",
            "fuzz",
          );

          assert.equal(decoded, jsonText);
        },
      });
    });
  },
);

test(
  "fuzz: parseAnySaveData / validateSaveText 对任意文本保持结构约束",
  { timeout: 30000 },
  () => {
    quietWarnings(() => {
      runFuzz({
        name: "save-backup-validate",
        gen: (rng) =>
          rng.bool(0.6)
            ? genString(rng, { maxLength: 200 })
            : JSON.stringify(genJsonValue(rng, { maxDepth: 4, extras: false })),
        check: (text) => {
          const parsed = SaveBackupMetadata.parseAnySaveData(text);

          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            assert.throws(
              () => SaveBackupMetadata.validateSaveText(text),
              /./,
              "无法解析或非对象的文本必须被 validateSaveText 拒绝",
            );
            return;
          }

          let validated;

          try {
            validated = SaveBackupMetadata.validateSaveText(text);
          } catch (error) {
            assert.ok(error instanceof Error);
            assert.ok(error.message.length > 0);
            return;
          }

          assert.equal(typeof validated, "object");
          assert.ok(
            validated.system &&
              typeof validated.system === "object" &&
              !Array.isArray(validated.system),
          );
          assert.ok(
            validated.party &&
              typeof validated.party === "object" &&
              !Array.isArray(validated.party),
          );
          assert.ok(
            ["actors", "switches", "variables", "player", "map"].some((key) =>
              Object.prototype.hasOwnProperty.call(validated, key),
            ),
          );
        },
      });
    });
  },
);
