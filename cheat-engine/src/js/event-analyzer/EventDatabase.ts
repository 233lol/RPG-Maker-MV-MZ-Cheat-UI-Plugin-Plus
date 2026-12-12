import { getAppRoot, isMZEngine } from "../SettingsPath.js";

/**
 * 事件数据源：当前地图、公共事件、敌群，以及按需从 data/MapXXX.json 读取
 * 其它地图。只读取数据，不进入地图、不执行事件。
 */
export class EventDatabase {
  declare game: any;
  declare readMapFile: ((mapId: number) => any) | null;
  declare dataDir: string;
  declare _commonEvents: Map<number, any>;
  declare _mapEvents: Map<string, any>;
  declare _battleTroops: Map<number, any>;
  declare _loadedMaps: Set<number>;
  declare _mapInfos: Map<number, string>;
  declare _currentMapId: number;
  declare _pendingMapLoads: Map<number, Promise<any | null>>;

  constructor(
    game?: any,
    options: { readMapFile?: (mapId: number) => any; dataDir?: string } = {},
  ) {
    this.game =
      game || (typeof window !== "undefined" ? (window as any) : null);
    this.readMapFile = options.readMapFile || null;
    this.dataDir = options.dataDir || "";
    this._commonEvents = new Map();
    this._mapEvents = new Map();
    this._battleTroops = new Map();
    this._loadedMaps = new Set();
    this._mapInfos = new Map();
    this._currentMapId = 0;
    this._pendingMapLoads = new Map();
  }

  loadFromGlobals(): boolean {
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

  _loadCommonEvents(): void {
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

  _loadBattleTroops(): void {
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

  _loadMapInfos(): void {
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

  _loadCurrentMap(): void {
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

  getCommonEvent(id: number): any {
    return this._commonEvents.get(Number(id)) || null;
  }

  getMapEvent(mapId: number, eventId: number): any {
    return this._mapEvents.get(`${mapId}:${eventId}`) || null;
  }

  getMapEvents(mapId: number): any[] {
    const events: any[] = [];

    for (const [key, event] of this._mapEvents) {
      if (key.startsWith(`${mapId}:`)) {
        events.push(event);
      }
    }

    return events.sort((a, b) => a.id - b.id);
  }

  getBattleTroop(troopId: number): any {
    return this._battleTroops.get(Number(troopId)) || null;
  }

  getAllCommonEvents(): { id: number; name: string }[] {
    return [...this._commonEvents.values()]
      .map((ce) => ({ id: ce.id, name: ce.name || `Common Event ${ce.id}` }))
      .sort((a, b) => a.id - b.id);
  }

  getAllBattleTroops(): { id: number; name: string }[] {
    return [...this._battleTroops.values()]
      .map((troop) => ({
        id: troop.id,
        name: troop.name || `Troop ${troop.id}`,
      }))
      .sort((a, b) => a.id - b.id);
  }

  getAllMapInfos(): { id: number; name: string }[] {
    return [...this._mapInfos.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.id - b.id);
  }

  getAllLoadedMaps(): { id: number; name: string }[] {
    return [...this._loadedMaps]
      .map((id) => ({ id, name: this._mapInfos.get(id) || `Map ${id}` }))
      .sort((a, b) => a.id - b.id);
  }

  getCurrentMapId(): number {
    return this._currentMapId;
  }

  isMapLoaded(mapId: number): boolean {
    return this._loadedMaps.has(Number(mapId));
  }

  async loadMap(mapId: number): Promise<boolean> {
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

  /** 读取整张地图数据（预览用），不写入事件索引。 */
  loadMapData(mapId: number): Promise<any | null> {
    return this._fetchMapData(mapId);
  }

  _fetchMapData(mapId: number): Promise<any | null> {
    const key = Number(mapId);

    if (!Number.isFinite(key)) {
      return Promise.resolve(null);
    }

    const pending = this._pendingMapLoads.get(key);

    if (pending) {
      // 同一张地图连续点两次 / 两个面板同时请求时只读一次文件。
      return pending;
    }

    const promise = this._loadMapDataUnlocked(mapId);

    this._pendingMapLoads.set(key, promise);
    promise.then(
      () => this._pendingMapLoads.delete(key),
      () => this._pendingMapLoads.delete(key),
    );

    return promise;
  }

  _loadMapDataUnlocked(mapId: number): Promise<any | null> {
    if (this.readMapFile) {
      try {
        return Promise.resolve(this.readMapFile(mapId));
      } catch (error: any) {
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

        // 优先用异步读取，大 MapXXX.json 不要卡在 UI / 游戏线程上。
        if (fs.promises && typeof fs.promises.readFile === "function") {
          return fs.promises.readFile(filePath, "utf-8").then(
            (text: string) => {
              try {
                return JSON.parse(text);
              } catch (error: any) {
                return null;
              }
            },
            () => null,
          );
        }

        return Promise.resolve(JSON.parse(fs.readFileSync(filePath, "utf-8")));
      }
    } catch (error: any) {
      return Promise.resolve(null);
    }

    return new Promise<any>((resolve) => {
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
            } catch (error: any) {
              resolve(null);
            }
          } else {
            resolve(null);
          }
        };
        xhr.onerror = () => resolve(null);
        xhr.send();
      } catch (error: any) {
        resolve(null);
      }
    });
  }
}
