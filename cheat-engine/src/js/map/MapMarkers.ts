import { KEY_VALUE_STORAGE } from "../KeyValueStorage.js";
import { MapEventClassifier } from "../map-event/classifier.js";
import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";

export const MAP_MARKER_COLORS = Object.freeze({
  actor: "#34d399",
  saved: "#fbbf24",
  npc: "#38bdf8",
  enemy: "#fb7185",
  treasure: "#fbbf24",
  event: "#c4b5fd",
});

export const MAP_MARKER_LABELS = Object.freeze({
  actor: "Party member",
  saved: "Saved point",
  npc: "NPC",
  enemy: "Enemy",
  treasure: "Treasure",
  event: "Event",
});

export const SAVED_TAG_COLORS = Object.freeze({
  shop: "#f59e0b",
  boss: "#ef4444",
  checkpoint: "#22c55e",
  npc: "#38bdf8",
  farming: "#84cc16",
  danger: "#dc2626",
});

export const SAVED_TAG_GLYPHS = Object.freeze({
  shop: "$",
  boss: "B",
  checkpoint: "C",
  npc: "N",
  farming: "F",
  danger: "!",
});

export function savedPointTag(tags: unknown): string {
  if (!Array.isArray(tags)) {
    return "";
  }

  for (const tag of tags) {
    if (typeof tag !== "string") {
      continue;
    }

    const key = tag.trim().toLowerCase();

    if (Object.prototype.hasOwnProperty.call(SAVED_TAG_COLORS, key)) {
      return key;
    }
  }

  return "";
}

// 标记搜索需要同时匹配英文类型名和当前界面语言。例如中文界面下
// 输入「敌人」应能找到 enemy 标记，而不是只能输入英文 "enemy"。
const MAP_MARKER_LABEL_KEYS: Record<string, TranslationKey> = {
  actor: "mapEvent.markerKind.actor",
  saved: "mapEvent.markerKind.saved",
  npc: "mapEvent.markerKind.npc",
  enemy: "mapEvent.markerKind.enemy",
  treasure: "mapEvent.markerKind.treasure",
  event: "mapEvent.markerKind.event",
};

function localizedMarkerLabel(kind: string): string {
  const key = MAP_MARKER_LABEL_KEYS[kind];

  return key ? t(key) : "";
}

function eventPosition(event: any): { x: number; y: number } | null {
  const x = Number.isFinite(event._realX)
    ? event._realX
    : Number.isFinite(event.x)
      ? event.x
      : event._x;
  const y = Number.isFinite(event._realY)
    ? event._realY
    : Number.isFinite(event.y)
      ? event.y
      : event._y;

  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function characterNameOf(event: any, data: any, page: any): string {
  if (typeof event.characterName === "function") {
    return String(event.characterName() || "");
  }

  if (event._characterName !== undefined) {
    return String(event._characterName || "");
  }

  return String(
    (page && page.image && page.image.characterName) ||
      (data && data.pages && data.pages[0] && data.pages[0].image
        ? data.pages[0].image.characterName
        : "") ||
      "",
  );
}

function finite(value: unknown, fallback: number): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

function characterSpriteInfo(event: any, data: any, page: any) {
  const name = characterNameOf(event, data, page);

  if (!name) {
    return {};
  }

  const image =
    (page && page.image) ||
    (data && data.pages && data.pages[0] && data.pages[0].image) ||
    {};
  let index = image.characterIndex;

  try {
    if (typeof event.characterIndex === "function") {
      index = event.characterIndex();
    }
  } catch (error: any) {
    // 保持页面数据里的 index
  }

  return {
    characterName: name,
    characterHue: finite(event._characterHue, finite(image.characterHue, 0)),
    characterIndex: finite(index, 0),
    direction: finite(event._direction, 2),
    pattern: finite(event._pattern, 1),
  };
}

export function classifyEvent(
  _game: any,
  event: any,
  data: any,
  page: any,
): string {
  if (
    MapEventClassifier.isTreasureEvent(event) ||
    (data && MapEventClassifier.isTreasureEvent(data))
  ) {
    return "treasure";
  }

  if (MapEventClassifier.isEnemyEvent(event)) {
    return "enemy";
  }

  const characterName = characterNameOf(event, data, page);
  return characterName ? "npc" : "event";
}

export function readMapMarkers(game: any): any[] {
  const map = game && game.$gameMap;

  if (!map) {
    return [];
  }

  const source =
    typeof map.events === "function" ? map.events() : map._events || [];
  const dataMap = game.$dataMap;

  return source.reduce((rows: any, event: any) => {
    if (!event || event._erased || event._pageIndex === -1) {
      return rows;
    }

    const position = eventPosition(event);

    if (!position) {
      return rows;
    }

    try {
      const eventId =
        Number(event._eventId || (event.eventId && event.eventId())) || 0;
      const data = dataMap && dataMap.events && dataMap.events[eventId];
      const page =
        typeof event.page === "function"
          ? event.page()
          : data && data.pages && data.pages[event._pageIndex || 0];
      const kind = classifyEvent(game, event, data, page);

      rows.push({
        id: "event-" + eventId,
        eventId,
        name: String((data && data.name) || "Event " + eventId),
        x: position.x,
        y: position.y,
        kind,
        color: (MAP_MARKER_COLORS as Record<string, string>)[kind],
        ...characterSpriteInfo(event, data, page),
        transparent:
          typeof event.isTransparent === "function"
            ? event.isTransparent()
            : !!event._transparent,
        opacity: Number(
          typeof event.opacity === "function"
            ? event.opacity()
            : event._opacity === undefined
              ? 255
              : event._opacity,
        ),
      });
    } catch (error: any) {
      // 异常事件不能影响其余标记
    }

    return rows;
  }, []);
}

export function readPartyMarkers(game: any): any[] {
  const player = game && game.$gamePlayer;
  const party = game && game.$gameParty;

  if (!player || !party) {
    return [];
  }

  const rows: any[] = [];

  const add = (character: any, actor: any) => {
    if (!character || !actor || typeof actor.actorId !== "function") {
      return;
    }

    if (
      character._transparent ||
      (typeof character.isVisible === "function" && !character.isVisible())
    ) {
      return;
    }

    const id = Number(actor.actorId());
    const position = eventPosition(character);

    if (!Number.isInteger(id) || id < 1 || !position) {
      return;
    }

    rows.push({
      id: "actor-" + id,
      actorId: id,
      name: String(actor.name ? actor.name() : "Actor " + id),
      x: position.x,
      y: position.y,
      kind: "actor",
      color: MAP_MARKER_COLORS.actor,
      isPlayer: character === player,
      characterName: String(
        typeof actor.characterName === "function" ? actor.characterName() : "",
      ),
      characterHue: finite(
        typeof actor.characterHue === "function" ? actor.characterHue() : 0,
        0,
      ),
      characterIndex: finite(
        typeof actor.characterIndex === "function" ? actor.characterIndex() : 0,
        0,
      ),
      direction: finite(character._direction, 2),
      pattern: finite(character._pattern, 1),
    });
  };

  add(player, party.leader && party.leader());

  const followers =
    player.followers && player.followers ? player.followers() : null;
  const list =
    followers && typeof followers.visibleFollowers === "function"
      ? followers.visibleFollowers()
      : (followers && followers._data) || [];

  (list || []).forEach((follower: any) => {
    add(follower, follower.actor && follower.actor());
  });

  return rows;
}

export function parseSavedPoints(raw: unknown, mapId: number): any[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(String(raw));

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (point) =>
          point &&
          typeof point === "object" &&
          Number(point.mapId) === Number(mapId) &&
          Number.isFinite(Number(point.x)) &&
          Number.isFinite(Number(point.y)),
      )
      .map((point, index) => {
        const flags = Array.isArray(point.flags)
          ? point.flags.filter((tag: any) => typeof tag === "string")
          : [];
        const tag = savedPointTag(flags);

        return {
          id: "saved-" + index,
          name: String(point.name || ""),
          x: Number(point.x),
          y: Number(point.y),
          flags,
          tag,
          glyph: tag ? (SAVED_TAG_GLYPHS as Record<string, string>)[tag] : "",
          kind: "saved",
          color: tag
            ? (SAVED_TAG_COLORS as Record<string, string>)[tag]
            : MAP_MARKER_COLORS.saved,
        };
      });
  } catch (error: any) {
    return [];
  }
}

export function readSavedPoints(
  game: any,
  raw: string | null = KEY_VALUE_STORAGE.getItem("cheat.locations"),
): any[] {
  const mapId =
    game && game.$gameMap && typeof game.$gameMap.mapId === "function"
      ? game.$gameMap.mapId()
      : 0;

  return parseSavedPoints(raw, mapId);
}

export function markerVisible(
  marker: any,
  layers: any,
  showMarkers = true,
): boolean {
  if (!marker || !showMarkers) {
    return false;
  }

  if (marker.kind === "actor") {
    return layers.player !== false;
  }

  if (marker.kind === "saved") {
    return layers.savedPoints !== false;
  }

  const key: string =
    (
      {
        npc: "npcs",
        enemy: "enemies",
        treasure: "treasures",
        event: "events",
      } as Record<string, string>
    )[marker.kind] || "events";

  return !marker.transparent && marker.opacity !== 0 && layers[key] !== false;
}

export function filterMarkers(markers: any[], query: string): any[] {
  const words = String(query || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) {
    return markers.slice();
  }

  return markers.filter((marker) => {
    const text = [
      marker.name,
      marker.id,
      marker.eventId,
      marker.kind,
      (MAP_MARKER_LABELS as Record<string, string>)[marker.kind],
      localizedMarkerLabel(marker.kind),
    ]
      .join(" ")
      .toLowerCase();

    return words.every((word) => text.includes(word));
  });
}
