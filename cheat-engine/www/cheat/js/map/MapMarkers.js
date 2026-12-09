// @ts-check
import { KEY_VALUE_STORAGE } from "../KeyValueStorage.js";
import { MapEventClassifier } from "../map-event/classifier.js";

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

/**
 * @param {any} event
 * @returns {{ x: number, y: number } | null}
 */
function eventPosition(event) {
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

/**
 * @param {any} event
 * @param {any} data
 * @param {any} page
 * @returns {string}
 */
function characterNameOf(event, data, page) {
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

/**
 * @param {any} game
 * @param {any} event
 * @param {any} data
 * @param {any} page
 * @returns {string}
 */
export function classifyEvent(game, event, data, page) {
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

/**
 * @param {any} game
 * @returns {any[]}
 */
export function readMapMarkers(game) {
  const map = game && game.$gameMap;

  if (!map) {
    return [];
  }

  const source =
    typeof map.events === "function" ? map.events() : map._events || [];
  const dataMap = game.$dataMap;

  return source.reduce((rows, event) => {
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
        color: MAP_MARKER_COLORS[kind],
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
    } catch (error) {
      // 异常事件不能影响其余标记
    }

    return rows;
  }, []);
}

/**
 * @param {any} game
 * @returns {any[]}
 */
export function readPartyMarkers(game) {
  const player = game && game.$gamePlayer;
  const party = game && game.$gameParty;

  if (!player || !party) {
    return [];
  }

  const rows = [];

  /** @param {any} character @param {any} actor */
  const add = (character, actor) => {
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
    });
  };

  add(player, party.leader && party.leader());

  const followers =
    player.followers && player.followers ? player.followers() : null;
  const list =
    followers && typeof followers.visibleFollowers === "function"
      ? followers.visibleFollowers()
      : (followers && followers._data) || [];

  (list || []).forEach((follower) => {
    add(follower, follower.actor && follower.actor());
  });

  return rows;
}

/**
 * @param {unknown} raw
 * @param {number} mapId
 * @returns {any[]}
 */
export function parseSavedPoints(raw, mapId) {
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
      .map((point, index) => ({
        id: "saved-" + index,
        name: String(point.name || ""),
        x: Number(point.x),
        y: Number(point.y),
        flags: Array.isArray(point.flags)
          ? point.flags.filter((tag) => typeof tag === "string")
          : [],
        kind: "saved",
        color: MAP_MARKER_COLORS.saved,
      }));
  } catch (error) {
    return [];
  }
}

/**
 * @param {any} game
 * @param {string} [raw]
 * @returns {any[]}
 */
export function readSavedPoints(
  game,
  raw = KEY_VALUE_STORAGE.getItem("cheat.locations"),
) {
  const mapId =
    game && game.$gameMap && typeof game.$gameMap.mapId === "function"
      ? game.$gameMap.mapId()
      : 0;

  return parseSavedPoints(raw, mapId);
}

/**
 * @param {any} marker
 * @param {any} layers
 * @param {boolean} [showMarkers]
 * @returns {boolean}
 */
export function markerVisible(marker, layers, showMarkers = true) {
  if (!marker || !showMarkers) {
    return false;
  }

  if (marker.kind === "actor") {
    return layers.player !== false;
  }

  if (marker.kind === "saved") {
    return true;
  }

  const key =
    {
      npc: "npcs",
      enemy: "enemies",
      treasure: "treasures",
      event: "events",
    }[marker.kind] || "events";

  return !marker.transparent && marker.opacity !== 0 && layers[key] !== false;
}

/**
 * @param {any} markers
 * @param {string} query
 * @returns {any[]}
 */
export function filterMarkers(markers, query) {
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
      MAP_MARKER_LABELS[marker.kind],
    ]
      .join(" ")
      .toLowerCase();

    return words.every((word) => text.includes(word));
  });
}
