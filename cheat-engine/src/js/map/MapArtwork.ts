// 真实地图素材渲染：优先复用游戏自己的 Tilemap 绘制方法，得到和游戏内
// 一致的自动元件、阴影、桌面边缘与上层图块；素材不可用时返回 null，
// 由面板回退到雷达视图。

function bitmapImage(bitmap: any): any {
  try {
    if (!bitmap || (bitmap.isReady && !bitmap.isReady())) {
      return null;
    }

    return bitmap.canvas || bitmap._canvas || bitmap._image || null;
  } catch (error: any) {
    return null;
  }
}

export function mapArtworkScale(
  width: number,
  height: number,
  maxTileSize = 16,
): number {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const max = Math.max(1, Math.min(48, Math.floor(Number(maxTileSize) || 16)));

  return Math.max(
    1,
    Math.min(
      max,
      Math.floor(4096 / Math.max(w, h)),
      Math.floor(Math.sqrt(8388608 / (w * h))),
    ),
  );
}

function tilePainter(
  game: any,
  entry: any,
  ctx: any,
  scale: number,
  data: any,
  detached: boolean,
  layers: any,
): any {
  const proto = game.Tilemap && game.Tilemap.prototype;

  if (!proto || (!proto._drawTile && !proto._addTile)) {
    return null;
  }

  const painter = Object.create(proto);
  const map = game.$gameMap;
  const tw = detached
    ? Number(
        data.tileWidth || (game.$dataSystem && game.$dataSystem.tileSize),
      ) || 48
    : map.tileWidth
      ? map.tileWidth()
      : 48;
  const th = detached
    ? Number(
        data.tileHeight || (game.$dataSystem && game.$dataSystem.tileSize),
      ) || 48
    : map.tileHeight
      ? map.tileHeight()
      : 48;

  Object.defineProperties(painter, {
    tileWidth: { value: tw },
    tileHeight: { value: th },
    _tileWidth: { value: tw },
    _tileHeight: { value: th },
  });

  painter.bitmaps = entry.bitmaps;
  painter.flags = entry.flags || [];

  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      (x * scale) / tw,
      (y * scale) / th,
      (w * scale) / tw,
      (h * scale) / th,
    );
  };

  const blit = (
    source: any,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) => {
    const image = bitmapImage(source);

    if (image) {
      ctx.drawImage(
        image,
        sx,
        sy,
        sw,
        sh,
        (dx * scale) / tw,
        (dy * scale) / th,
        (dw * scale) / tw,
        (dh * scale) / th,
      );
    }
  };

  const target = {
    bltImage: blit,
    blt: blit,
    fillRect: fill,
    addRect(
      set: number,
      sx: number,
      sy: number,
      dx: number,
      dy: number,
      w: number,
      h: number,
    ) {
      if (set < 0) {
        fill(dx, dy, w, h, "rgba(0,0,0,0.5)");
      } else {
        blit(entry.bitmaps[set], sx, sy, w, h, dx, dy, w, h);
      }
    },
  };

  const draw = (
    methodMV: string,
    methodMZ: string,
    value: number,
    dx: number,
    dy: number,
  ) => {
    const method = painter[methodMV] || painter[methodMZ];

    if (method) {
      method.call(painter, target, value, dx, dy);
    }
  };

  return {
    cell(dataMap: any, x: number, y: number, frame: number) {
      painter.animationFrame = frame;

      const w = dataMap.width;
      const h = dataMap.height;

      const read = (z: number, yy: number) => {
        if (yy < 0) {
          yy =
            dataMap.scrollType === 1 || dataMap.scrollType === 3 ? h - 1 : -1;
        }

        return yy < 0 ? 0 : dataMap.data[(z * h + yy) * w + x] || 0;
      };

      const ids = [read(0, y), read(1, y), read(2, y), read(3, y)];
      const upper: any[] = [];
      const dx = x * tw;
      const dy = y * th;

      const tile = (id: number) => {
        if (painter.flags[id] & 0x10) {
          upper.push(id);
        } else {
          draw("_drawTile", "_addTile", id, dx, dy);
        }
      };

      ctx.clearRect(x * scale, y * scale, scale, scale);
      fill(dx, dy, tw, th, "#0a0a12");
      tile(ids[0]);
      tile(ids[1]);

      if (layers.shadows !== false) {
        draw("_drawShadow", "_addShadow", read(4, y), dx, dy);
      }

      const above = read(1, y - 1);

      if (
        painter.flags[above] & 0x80 &&
        !(painter.flags[ids[1]] & 0x80) &&
        !(game.Tilemap.isShadowingTile && game.Tilemap.isShadowingTile(ids[0]))
      ) {
        draw("_drawTableEdge", "_addTableEdge", above, dx, dy);
      }

      tile(ids[2]);
      tile(ids[3]);

      if (layers.upperTiles !== false) {
        upper.forEach((id) => draw("_drawTile", "_addTile", id, dx, dy));
      }

      return ids.some((id) => id >= 2048 && id < 2816);
    },
  };
}

export function createMapArtwork(
  game: any,
  options: { maxTileSize?: number } = {},
): any {
  const maxTileSize = Math.max(
    1,
    Math.min(48, Math.floor(Number(options.maxTileSize) || 16)),
  );
  let assets: any = null;
  let cache: any = null;
  let lastStatus = { stage: "idle", detail: "" };

  function load(tilesetId: number) {
    const row = game.$dataTilesets && game.$dataTilesets[tilesetId];
    const names = row ? row.tilesetNames || row.tileset_names || [] : [];
    const key = tilesetId + ":" + names.join("|");

    if (!assets || assets.key !== key || assets.row !== row) {
      const bitmaps: any[] = [];

      for (let i = 0; i < 9; i++) {
        let bitmap: any = null;

        try {
          if (names[i]) {
            bitmap = game.ImageManager.loadTileset(names[i]);
          }
        } catch (error: any) {
          // 缺失素材在下面统一报告
        }

        bitmaps.push(bitmap);
      }

      assets = {
        key,
        row,
        bitmaps,
        names: names.slice(),
        flags: row ? row.flags : [],
        createdAt: Date.now(),
      };
    }

    assets.canvases = assets.bitmaps.map(bitmapImage);
    assets.flags = row ? row.flags : [];
    assets.names = names.slice();
    assets.allReady = assets.names.every(
      (name: any, index: any) => !name || !!assets.canvases[index],
    );

    return assets;
  }

  function render(mapData?: any, mapId?: number, layers: any = {}) {
    const data = mapData || game.$dataMap;
    const map = game.$gameMap;

    if (!data || !data.data || !map || !data.width || !data.height) {
      lastStatus = { stage: "no-datamap", detail: "No map is loaded." };
      return null;
    }

    const tilesetId = mapData
      ? data.tilesetId
      : map.tilesetId
        ? map.tilesetId()
        : data.tilesetId;
    const entry = load(tilesetId);

    if (!entry.allReady && Date.now() - entry.createdAt < 8000) {
      lastStatus = {
        stage: "tiles-loading",
        detail: "Loading map artwork; radar shown temporarily.",
      };
      return null;
    }

    if (!entry.canvases.some(Boolean)) {
      lastStatus = {
        stage: "tiles-unavailable",
        detail: "Tileset images unavailable; radar shown.",
      };
      return null;
    }

    const w = data.width;
    const h = data.height;
    const scale = mapArtworkScale(w, h, maxTileSize);

    if (
      w * scale > 4096 ||
      h * scale > 4096 ||
      w * h * scale * scale > 8388608
    ) {
      lastStatus = {
        stage: "map-too-large",
        detail: "Map exceeds artwork memory limit; radar shown.",
      };
      return null;
    }

    const key = [
      mapData ? mapId : map.mapId(),
      entry.key,
      w,
      h,
      entry.canvases.map(Boolean).join(),
      layers.shadows !== false,
      layers.upperTiles !== false,
    ].join(":");
    const frame = Math.floor(
      ((game.Graphics && game.Graphics.frameCount) || 0) / 30,
    );

    try {
      if (
        !cache ||
        cache.key !== key ||
        cache.map !== data ||
        cache.tiles !== data.data ||
        cache.flags !== entry.flags
      ) {
        const doc =
          game.document || (typeof document !== "undefined" ? document : null);

        if (!doc) {
          throw new Error("Canvas document unavailable");
        }

        const canvas = doc.createElement("canvas");
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext("2d");

        if (!ctx) {
          throw new Error("Canvas 2D unavailable");
        }

        ctx.imageSmoothingEnabled = false;
        const painter = tilePainter(
          game,
          entry,
          ctx,
          scale,
          data,
          !!mapData,
          layers,
        );

        if (!painter) {
          throw new Error("Game Tilemap drawing methods unavailable");
        }

        const animated: any[] = [];

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (painter.cell(data, x, y, frame)) {
              animated.push({ x, y });
            }
          }
        }

        cache = {
          key,
          map: data,
          tiles: data.data,
          flags: entry.flags,
          canvas,
          painter,
          animated,
          frame,
        };
      } else if (cache.frame !== frame) {
        cache.animated.forEach((cell: any) =>
          cache.painter.cell(data, cell.x, cell.y, frame),
        );
        cache.frame = frame;
      }

      lastStatus = {
        stage: entry.allReady ? "ok" : "tiles-partial",
        detail: entry.allReady
          ? "Live map artwork"
          : "Some tileset images are unavailable.",
      };

      return cache.canvas;
    } catch (error: any) {
      cache = null;
      lastStatus = {
        stage: "render-unavailable",
        detail: String(error.message || error) + "; radar shown.",
      };
      return null;
    }
  }

  return {
    load,
    render,
    status: () => Object.assign({}, lastStatus),
    clear() {
      cache = null;
      assets = null;
    },
  };
}

const artworkByGame: WeakMap<any, any> = new WeakMap();

export function getMapArtwork(game: any): any {
  if (!game) {
    return null;
  }

  let artwork = artworkByGame.get(game);

  if (!artwork) {
    artwork = createMapArtwork(game);
    artworkByGame.set(game, artwork);
  }

  return artwork;
}
