import test from "node:test";
import assert from "node:assert/strict";

import {
  PORTABLE_PROFILE_KIND,
  PORTABLE_PROFILE_VERSION,
  countPortableProfile,
  normalizePortableProfile,
  parsePortableProfile,
  serializePortableProfile,
} from "../../cheat-engine/www/cheat/js/portable-settings/profile.js";
import { genJsonValue, genString, runFuzz } from "./harness.mjs";

test(
  "fuzz: parsePortableProfile 对任意文本安全失败或返回合法配置",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "portable-profile-parse-text",
      gen: (rng) => genString(rng, { maxLength: 120 }),
      check: (text) => {
        const result = parsePortableProfile(text);

        assert.equal(typeof result.ok, "boolean");
        assert.ok(Array.isArray(result.errors));
        assert.ok(Array.isArray(result.warnings));
        assert.ok(
          result.errors.every((entry) => typeof entry === "string"),
          "errors 必须全是字符串",
        );
        assert.ok(
          result.warnings.every((entry) => typeof entry === "string"),
          "warnings 必须全是字符串",
        );

        if (result.ok) {
          assert.ok(result.profile);
          assert.equal(result.profile.kind, PORTABLE_PROFILE_KIND);
          assert.equal(result.profile.version, PORTABLE_PROFILE_VERSION);
          assert.deepEqual(result.errors, []);
          countPortableProfile(result.profile);
        } else {
          assert.equal(result.profile, null);
          assert.ok(result.errors.length > 0);
        }
      },
    });
  },
);

test(
  "fuzz: normalizePortableProfile 幂等且不受原型污染影响",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "portable-profile-normalize",
      gen: (rng) => genJsonValue(rng, { maxDepth: 4 }),
      check: (input) => {
        const result = normalizePortableProfile(input);

        assert.equal(typeof result.ok, "boolean");
        assert.ok(Array.isArray(result.errors));
        assert.ok(Array.isArray(result.warnings));
        assert.equal(
          Object.prototype.polluted,
          undefined,
          "归一化不应污染 Object.prototype",
        );

        if (!result.ok) {
          assert.equal(result.profile, null);
          return;
        }

        const profile = result.profile;
        const json = serializePortableProfile(profile);
        const again = parsePortableProfile(json);

        assert.equal(again.ok, true);
        assert.deepEqual(again.profile, profile, "归一化结果应幂等");

        const counts = countPortableProfile(profile);
        assert.ok(counts.shortcuts <= 100);
        assert.ok(counts.gameOptions <= 200);
        assert.ok(counts.data <= 5000 + 100 + 1000);
      },
    });
  },
);
