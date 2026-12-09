// @ts-check
import { getAppRoot, isMZEngine } from "../SettingsPath.js";

/**
 * 事件数据源：当前地图、公共事件、敌群，以及按需从 data/MapXXX.json 读取
 * 其它地图。只读取数据，不进入地图、不执行事件。
 */
export class EventDatabase {
  /**
   * @param {any} [game]
   * @param {{ readMapFile?: (mapId: number) => any, dataDir?: string }} [options]
   */
  constructor(game, options = {}) {
    this.game =
      game ||
      (typeof window !== "undefined" ? /** @type {any} */ (window) : null);
    this.readMapFile = options.readMapFile || null;
    this.dataDir = options.dataDir || "";
    /** @type {Map<number, any>} */
    this._commonEvents = new Map();
    /** @type {Map<string, any>} */
    this._mapEvents = new Map();
    /** @type {Map<number, any>} */
    this._battleTroops = new Map();
    /** @type {Set<number>} */
    this._loadedMaps = new Set();
    /** @type {Map<number, string>} */
    this._mapInfos = new Map();
    this._currentMapId = 0;
  }

  loadFromGlobals() {
    const game = this.game;

    if (!game) {
      return false;
    }

    this._loadCommonEvents();
    this._loadBattleTroops();
    this._loadMapInfos();
    this._loadCurrentMap();

    return true;
  }

  _loadCommonEvents() {
    const data = this.game.$dataCommonEvents;

    if (!Array.isArray(data)) {
      return;
    }

    for (const ce of data) {
      if (ce && ce.id) {
        this._commonEvents.set(ce.id, ce);
      }
    }
  }

  _loadBattleTroops() {
    const data = this.game.$dataTroops;

    if (!Array.isArray(data)) {
      return;
    }

    for (const troop of data) {
      if (troop && troop.id) {
        this._battleTroops.set(troop.id, troop);
      }
    }
  }

  _loadMapInfos() {
    const data = this.game.$dataMapInfos;

    if (!Array.isArray(data)) {
      return;
    }

    for (const info of data) {
      if (info && info.id) {
        this._mapInfos.set(info.id, info.name || `Map ${info.id}`);
      }
    }
  }

  _loadCurrentMap() {
    const dataMap = this.game.$dataMap;
    const gameMap = this.game.$gameMap;

    if (!dataMap || !Array.isArray(dataMap.events)) {
      return;
    }

    const mapId =
      gameMap && typeof gameMap.mapId === "function" ? gameMap.mapId() : 0;
    this._currentMapId = Number(mapId) || 0;

    for (const key of [...this._mapEvents.keys()]) {
      if (key.startsWith(`${mapId}:`)) {
        this._mapEvents.delete(key);
      }
    }

    for (const event of dataMap.events) {
      if (event && event.id) {
        this._mapEvents.set(`${mapId}:${event.id}`, event);
      }
    }

    if (mapId) {
      this._loadedMaps.add(Number(mapId));
    }
  }

  /** @param {number} id */
  getCommonEvent(id) {
    return this._commonEvents.get(Number(id)) || null;
  }

  /**
   * @param {number} mapId
   * @param {number} eventId
   */
  getMapEvent(mapId, eventId) {
    return this._mapEvents.get(`${mapId}:${eventId}`) || null;
  }

  /** @param {number} mapId @returns {any[]} */
  getMapEvents(mapId) {
    const events = [];

    for (const [key, event] of this._mapEvents) {
      if (key.startsWith(`${mapId}:`)) {
        events.push(event);
      }
    }

    return events.sort((a, b) => a.id - b.id);
  }

  /** @param {number} troopId */
  getBattleTroop(troopId) {
    return this._battleTroops.get(Number(troopId)) || null;
  }

  /** @returns {{ id: number, name: string }[]} */
  getAllCommonEvents() {
    return [...this._commonEvents.values()]
      .map((ce) => ({ id: ce.id, name: ce.name || `Common Event ${ce.id}` }))
      .sort((a, b) => a.id - b.id);
  }

  /** @returns {{ id: number, name: string }[]} */
  getAllBattleTroops() {
    return [...this._battleTroops.values()]
      .map((troop) => ({
        id: troop.id,
        name: troop.name || `Troop ${troop.id}`,
      }))
      .sort((a, b) => a.id - b.id);
  }

  /** @returns {{ id: number, name: string }[]} */
  getAllMapInfos() {
    return [...this._mapInfos.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.id - b.id);
  }

  /** @returns {{ id: number, name: string }[]} */
  getAllLoadedMaps() {
    return [...this._loadedMaps]
      .map((id) => ({ id, name: this._mapInfos.get(id) || `Map ${id}` }))
      .sort((a, b) => a.id - b.id);
  }

  getCurrentMapId() {
    return this._currentMapId;
  }

  /** @param {number} mapId */
  isMapLoaded(mapId) {
    return this._loadedMaps.has(Number(mapId));
  }

  /**
   * @param {number} mapId
   * @returns {Promise<boolean>}
   */
  async loadMap(mapId) {
    if (this._loadedMaps.has(Number(mapId))) {
      return true;
    }

    const mapData = await this._fetchMapData(mapId);

    if (!mapData || !Array.isArray(mapData.events)) {
      return false;
    }

    for (const event of mapData.events) {
      if (event && event.id) {
        this._mapEvents.set(`${mapId}:${event.id}`, event);
      }
    }

    this._loadedMaps.add(Number(mapId));
    return true;
  }

  /**
   * @param {number} mapId
   * @returns {Promise<any | null>}
   */
  _fetchMapData(mapId) {
    if (this.readMapFile) {
      try {
        return Promise.resolve(this.readMapFile(mapId));
      } catch (error) {
        return Promise.resolve(null);
      }
    }

    const mapIdText = String(mapId).padStart(3, "0");
    const game = this.game;

    try {
      const isNwjs =
        game &&
        game.Utils &&
        typeof game.Utils.isNwjs === "function" &&
        game.Utils.isNwjs();

      if (isNwjs && game.require) {
        const fs = game.require("fs");
        const path = game.require("path");
        const dataDir =
          this.dataDir ||
          `${getAppRoot()}/${isMZEngine() ? "data" : "www/data"}`;
        const filePath = path.join(dataDir, `Map${mapIdText}.json`);

        if (!fs.existsSync(filePath)) {
          return Promise.resolve(null);
        }

        return Promise.resolve(JSON.parse(fs.readFileSync(filePath, "utf-8")));
      }
    } catch (error) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      try {
        const XHR =
          (game && game.XMLHttpRequest) ||
          (typeof XMLHttpRequest !== "undefined" ? XMLHttpRequest : null);

        if (!XHR) {
          resolve(null);
          return;
        }

        const location = String(
          (game && game.location && game.location.pathname) || "",
        );
        const isCheatWindow =
          location.includes("/cheat/") || location.includes("\\cheat\\");
        const prefix = isCheatWindow ? "../data/" : "data/";
        const xhr = new XHR();

        xhr.open("GET", `${prefix}Map${mapIdText}.json`);
        xhr.overrideMimeType("application/json");
        xhr.onload = () => {
          if (xhr.status < 400) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch (error) {
              resolve(null);
            }
          } else {
            resolve(null);
          }
        };
        xhr.onerror = () => resolve(null);
        xhr.send();
      } catch (error) {
        resolve(null);
      }
    });
  }
}
