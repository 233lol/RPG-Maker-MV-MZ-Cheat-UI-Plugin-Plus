import test from "node:test";
import assert from "node:assert/strict";

import {
  MAP_LAYER_DEFAULTS,
  normalizeMapLayers,
} from "../../cheat-engine/www/cheat/js/map/MapLayers.js";
import {
  MINIMAP_CORNERS,
  normalizeMinimapSettings,
} from "../../cheat-engine/www/cheat/js/map/MinimapSettings.js";
import {
  MESSAGE_LOG_RETENTION_MAX,
  MESSAGE_LOG_RETENTION_MIN,
  normalizeMessageLogPreferences,
} from "../../cheat-engine/www/cheat/js/message/MessageLogPreferences.js";
import {
  normalizeBooleanSetting,
  normalizeCanvasSize,
  normalizeEventKindFilter,
  normalizeEventSort,
  normalizeEventStateFilter,
  normalizeReadIntervalValue,
  normalizeViewMode,
} from "../../cheat-engine/www/cheat/js/map-event/settings.js";
import {
  favoriteKey,
  normalizeFavoriteKeys,
} from "../../cheat-engine/www/cheat/js/FavoriteService.js";
import { genJsonValue, genString, runFuzz } from "./harness.mjs";

test("fuzz: normalizeMapLayers 幂等且字段类型受限", { timeout: 30000 }, () => {
  const expectedKeys = Object.keys(MAP_LAYER_DEFAULTS).sort();

  runFuzz({
    name: "normalize-map-layers",
    gen: (rng) => genJsonValue(rng, { maxDepth: 2 }),
    check: (value) => {
      const layers = normalizeMapLayers(value);

      assert.deepEqual(Object.keys(layers).sort(), expectedKeys);
      assert.deepEqual(normalizeMapLayers(layers), layers);
      assert.ok([0.75, 1, 1.25, 1.5].includes(layers.markerScale));

      for (const key of expectedKeys) {
        if (key === "markerScale") {
          continue;
        }

        assert.equal(typeof layers[key], "boolean");
      }
    },
  });
});

test(
  "fuzz: normalizeMinimapSettings 幂等且数值被限制在范围内",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "normalize-minimap-settings",
      gen: (rng) => genJsonValue(rng, { maxDepth: 2 }),
      check: (value) => {
        const settings = normalizeMinimapSettings(value);

        assert.deepEqual(normalizeMinimapSettings(settings), settings);
        assert.equal(typeof settings.enabled, "boolean");
        assert.equal(typeof settings.showMarkers, "boolean");
        assert.equal(typeof settings.moveMode, "boolean");
        assert.ok(MINIMAP_CORNERS.includes(settings.corner));
        assert.ok(settings.mode === "follow" || settings.mode === "full");
        assert.ok(
          Number.isInteger(settings.width) &&
            settings.width >= 160 &&
            settings.width <= 480,
        );
        assert.ok(
          Number.isInteger(settings.height) &&
            settings.height >= 120 &&
            settings.height <= 360,
        );
        assert.ok(
          Number.isFinite(settings.opacity) &&
            settings.opacity >= 0.2 &&
            settings.opacity <= 1,
        );

        for (const axis of [settings.x, settings.y]) {
          assert.ok(
            axis === null ||
              (Number.isInteger(axis) && axis >= 0 && axis <= 20000),
          );
        }
      },
    });
  },
);

test(
  "fuzz: normalizeMessageLogPreferences 幂等且范围合法",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "normalize-message-log-preferences",
      gen: (rng) => genJsonValue(rng, { maxDepth: 2 }),
      check: (value) => {
        const prefs = normalizeMessageLogPreferences(value);

        assert.deepEqual(normalizeMessageLogPreferences(prefs), prefs);
        assert.ok(prefs.fontMode === "game" || prefs.fontMode === "plugin");
        assert.ok(prefs.sizeMode === "default" || prefs.sizeMode === "custom");
        assert.ok(
          Number.isInteger(prefs.fontSize) &&
            prefs.fontSize >= 12 &&
            prefs.fontSize <= 40,
        );
        assert.ok(
          Number.isInteger(prefs.retention) &&
            prefs.retention >= MESSAGE_LOG_RETENTION_MIN &&
            prefs.retention <= MESSAGE_LOG_RETENTION_MAX,
        );
        assert.equal(typeof prefs.persist, "boolean");
        assert.equal(typeof prefs.clearOnLoad, "boolean");
      },
    });
  },
);

test(
  "fuzz: 地图事件设置归一化器输出始终落在允许集合内",
  { timeout: 30000 },
  () => {
    const kindFilters = ["all", "npc", "enemy", "treasure", "event"];
    const stateFilters = ["all", "active", "inactive", "erased"];
    const sortModes = ["id", "distance", "name"];

    runFuzz({
      name: "normalize-map-event-settings",
      gen: (rng) => ({
        value: rng.bool(0.8)
          ? genJsonValue(rng, { maxDepth: 2 })
          : genString(rng, { maxLength: 30 }),
        fallback: rng.bool(),
      }),
      check: ({ value, fallback }) => {
        assert.equal(
          normalizeBooleanSetting(value, fallback),
          typeof value === "boolean" ? value : fallback,
        );
        assert.ok(["realistic", "radar"].includes(normalizeViewMode(value)));
        assert.ok(kindFilters.includes(normalizeEventKindFilter(value)));
        assert.ok(stateFilters.includes(normalizeEventStateFilter(value)));
        assert.ok(sortModes.includes(normalizeEventSort(value)));

        const interval = normalizeReadIntervalValue(value);
        assert.ok(
          Number.isInteger(interval) && interval >= 100 && interval <= 1000,
        );

        const canvas = normalizeCanvasSize(value);
        assert.ok(
          canvas === 0 ||
            (Number.isInteger(canvas) && canvas >= 300 && canvas <= 1200),
        );
      },
    });
  },
);

test(
  "fuzz: normalizeFavoriteKeys 只保留去重后的合法收藏键",
  { timeout: 30000 },
  () => {
    const validFavorite = /^(?:switch|variable|item|weapon|armor):[1-9]\d*$/;

    runFuzz({
      name: "normalize-favorite-keys",
      gen: (rng) => genJsonValue(rng, { maxDepth: 2, extras: true }),
      check: (value) => {
        const keys = normalizeFavoriteKeys(value);

        assert.ok(Array.isArray(keys));
        assert.equal(new Set(keys).size, keys.length);

        for (const key of keys) {
          assert.match(key, validFavorite);
          assert.equal(favoriteKey(key.split(":")[0], key.split(":")[1]), key);
        }

        assert.deepEqual(normalizeFavoriteKeys(keys), keys);
      },
    });
  },
);
