// 地图事件面板的展示 / 选择器 / 事件浏览器 computed。
import * as MapWindowPopout from "../MapWindowPopout.js";
import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";
import { baseUnit, cameraOrigin, clampCamera } from "../map/MapGeometry.js";
import { MINIMAP_CORNERS } from "../map/MinimapSettings.js";
import type { MapLayers } from "../map/MapLayers.js";
import { buildCommandTreeRows } from "../event-analyzer/CommandTree.js";
import type { CommandTreeRow } from "../event-analyzer/CommandTree.js";
import { buildCommonEventOptions, buildEventOptions } from "./tools.js";
import {
  filterEventInspectorRows,
  sortEventInspectorRows,
} from "./inspector.js";
import type { EventInspectorRow } from "./inspector.js";

export const mapEventComputed = {
  displayMapWidth() {
    if (!this.mapData) return 0;
    return this.limitedView
      ? Math.min(this.maxViewSize, this.mapData.width)
      : this.mapData.width;
  },

  displayMapHeight() {
    if (!this.mapData) return 0;
    return this.limitedView
      ? Math.min(this.maxViewSize, this.mapData.height)
      : this.mapData.height;
  },

  canvasStyle() {
    // 只有「真实视图 + 自动尺寸」由面板计算成可用区域大小，才用 100% 宽度；
    // 手动选择的像素尺寸 / 雷达视图保持画布原始像素尺寸，避免被 CSS 拉伸，
    // 让「地图大小」选项真正生效。
    const autoFill =
      this.viewMode === "realistic" && !(Number(this.canvasSize) > 0);
    const width = autoFill
      ? "100%"
      : `${Math.max(1, Math.round(Number(this.canvasWidth) || 1))}px`;

    return {
      display: "block",
      width,
      height: "auto",
      margin: autoFill ? "0" : "0 auto",
      border: "1px solid rgba(var(--v-theme-on-surface), 0.25)",
      borderRadius: "8px",
      backgroundColor: "#000",
      cursor: this.pathfindingMode
        ? "crosshair"
        : this.viewMode === "realistic"
          ? this.mapDragging
            ? "grabbing"
            : "grab"
          : this.clickToTeleportEnabled
            ? "pointer"
            : "default",
      touchAction: this.viewMode === "realistic" ? "none" : "auto",
      maxWidth: "100%",
    };
  },

  realisticView() {
    if (!this.mapData) {
      return null;
    }

    const width = Math.max(1, Number(this.canvasWidth) || 1);
    const height = Math.max(1, Number(this.canvasHeight) || 1);
    const mapWidth = Math.max(1, Number(this.mapData.width) || 1);
    const mapHeight = Math.max(1, Number(this.mapData.height) || 1);
    const fallback = baseUnit(mapWidth, mapHeight, width, height);
    const unit =
      Number.isFinite(this.realisticUnit) && this.realisticUnit > 0
        ? this.realisticUnit
        : fallback;
    const camera = this.followPlayer
      ? {
          x: this.playerPosition.x + 0.5,
          y: this.playerPosition.y + 0.5,
        }
      : this.realisticCamera;
    const clamped = clampCamera(
      camera,
      mapWidth,
      mapHeight,
      unit,
      width,
      height,
    );
    const origin = cameraOrigin(clamped, unit, width, height);

    return {
      width,
      height,
      unit,
      ox: origin.ox,
      oy: origin.oy,
      mapWidth,
      mapHeight,
      markerScale: Number(this.mapLayers.markerScale) || 1,
      camera: clamped,
    };
  },

  markerRows() {
    return this.collectMarkerRows();
  },

  markerOptions() {
    return this.collectMarkerRows().map((marker: any) => ({
      title:
        marker.name +
        " · " +
        t(`mapEvent.markerKind.${marker.kind}` as TranslationKey) +
        " (" +
        (marker.eventId || marker.actorId || marker.x + "," + marker.y) +
        ")",
      value: marker.id,
    }));
  },

  layerItems(): Array<{ key: keyof MapLayers; labelKey: TranslationKey }> {
    const layers = [
      ["background", "background"],
      ["grid", "grid"],
      ["shadows", "shadows"],
      ["upperTiles", "upperTiles"],
      ["npcs", "npcs"],
      ["enemies", "enemies"],
      ["treasures", "treasures"],
      ["events", "events"],
      ["player", "player"],
      ["labels", "labels"],
      ["sprites", "sprites"],
      ["savedPoints", "savedPoints"],
      ["blockedCells", "blockedCells"],
    ] as const;

    return layers.map(([key, label]) => ({
      key,
      labelKey: `mapEvent.layer.${label}`,
    }));
  },

  markerScaleItems() {
    return [0.75, 1, 1.25, 1.5].map((value) => ({
      title: `${Math.round(value * 100)}%`,
      value,
    }));
  },

  minimapCornerItems() {
    return MINIMAP_CORNERS.map((value) => ({
      title: t(`mapEvent.minimapCorner.${value}`),
      value,
    }));
  },

  viewModeItems() {
    return [
      { title: t("mapEvent.viewRealistic"), value: "realistic" },
      { title: t("mapEvent.viewRadar"), value: "radar" },
    ];
  },

  canvasSizeItems() {
    return [
      { title: t("mapEvent.mapSizeAuto"), value: 0 },
      ...[400, 500, 600, 750, 900, 1000].map((size) => ({
        title: `${size}px`,
        value: size,
      })),
    ];
  },

  popoutSupported() {
    // 地图窗口里不再嵌套打开第二个地图窗口。
    return (
      !(typeof window !== "undefined" && window.__CHEAT_MAP_WINDOW__) &&
      MapWindowPopout.isMapWindowSupported()
    );
  },

  minimapModeItems() {
    return [
      { title: t("mapEvent.minimapModeFollow"), value: "follow" },
      { title: t("mapEvent.minimapModeFull"), value: "full" },
    ];
  },

  selectedMarkerTitle() {
    if (!this.selectedMarker) {
      return "";
    }

    if (this.selectedMarker.name) {
      return this.selectedMarker.name;
    }

    return t("mapEvent.selectedTile", {
      x: this.selectedMarker.x,
      y: this.selectedMarker.y,
    });
  },

  selectedMarkerKindLabel() {
    const kind = String(
      (this.selectedMarker && this.selectedMarker.kind) || "",
    );
    return kind ? t(`mapEvent.markerKind.${kind}` as TranslationKey) : "";
  },

  selectedMarkerCoords() {
    const marker = this.selectedMarker;

    if (!marker) {
      return "";
    }

    return `${Math.floor(Number(marker.x) || 0)}, ${Math.floor(
      Number(marker.y) || 0,
    )}`;
  },

  selectedMarkerActorId(): number {
    const id = Number(this.selectedMarker && this.selectedMarker.actorId);

    return Number.isInteger(id) && id > 0 ? id : 0;
  },

  markerCanPickActor(): boolean {
    if (!this.selectedMarker) {
      return false;
    }

    return ["npc", "enemy", "event"].includes(this.selectedMarker.kind);
  },

  actorPickerRows() {
    const actors =
      typeof $dataActors !== "undefined" && Array.isArray($dataActors)
        ? $dataActors
        : [];
    const partyIds = new Set<number>();

    try {
      for (const member of $gameParty.members()) {
        partyIds.add(Number(member.actorId()));
      }
    } catch (error: any) {
      // 游戏未就绪时按非队伍角色处理
    }

    const words = String(this.actorPickerSearch || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return actors
      .filter((actor: any) => actor && Number(actor.id) > 0)
      .map((actor: any) => ({
        id: Number(actor.id),
        name: String(actor.name || `#${actor.id}`),
        inParty: partyIds.has(Number(actor.id)),
      }))
      .filter((row) =>
        words.every((word) =>
          `${row.name} ${row.id}`.toLowerCase().includes(word),
        ),
      );
  },

  eventOptions() {
    return buildEventOptions(this.mapEvents);
  },

  selectedEventOption() {
    const id = Number(this.eventTools && this.eventTools.selectedEventId);

    return this.eventOptions.find((option: any) => option.id === id) || null;
  },

  commonEventOptions() {
    const data =
      typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : [];

    return buildCommonEventOptions(data);
  },

  filteredEventRows(): EventInspectorRow[] {
    const rows = Array.isArray(this.eventTools.rows)
      ? this.eventTools.rows
      : [];

    return sortEventInspectorRows(
      filterEventInspectorRows(rows, {
        search: this.eventTools.search,
        kind: this.eventTools.kindFilter,
        state: this.eventTools.stateFilter,
      }),
      this.eventTools.sort,
    );
  },

  selectedEventRow(): EventInspectorRow | null {
    const id = Number(this.eventTools.selectedEventId);

    if (!id) {
      return null;
    }

    const byId = (
      this as unknown as {
        __eventRowsById?: Map<number, EventInspectorRow> | null;
      }
    ).__eventRowsById;

    if (byId && byId.size === (this.eventTools.rows || []).length) {
      const row = byId.get(id);

      if (row) {
        return row;
      }
    }

    return (
      (this.eventTools.rows || []).find(
        (row: EventInspectorRow) => Number(row.id) === id,
      ) || null
    );
  },

  selectedEventPages(): any[] {
    return this.getSelectedDataPages();
  },

  selectedPageIndex(): number {
    return this.getSelectedPageIndex();
  },

  selectedPageCommandRows(): CommandTreeRow[] {
    const page = this.selectedEventPages[this.selectedPageIndex];

    if (!page || !Array.isArray(page.list)) {
      return [];
    }

    const commonEvents =
      typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : null;
    const troops = typeof $dataTroops !== "undefined" ? $dataTroops : null;
    const db = {
      getCommonEvent(id: number) {
        return (commonEvents && commonEvents[id]) || null;
      },
      getBattleTroop(id: number) {
        return (troops && troops[id]) || null;
      },
    };

    return buildCommandTreeRows(
      page.list,
      db,
      typeof $dataSystem !== "undefined" ? $dataSystem : null,
    );
  },

  eventKindOptions() {
    return [
      { title: t("mapEvent.kindAll"), value: "all" },
      { title: t("mapEvent.markerKind.npc"), value: "npc" },
      { title: t("mapEvent.markerKind.enemy"), value: "enemy" },
      { title: t("mapEvent.markerKind.treasure"), value: "treasure" },
      { title: t("mapEvent.markerKind.event"), value: "event" },
    ];
  },

  eventStateOptions() {
    return [
      { title: t("mapEvent.stateAll"), value: "all" },
      { title: t("mapEvent.stateActive"), value: "active" },
      { title: t("mapEvent.stateInactive"), value: "inactive" },
      { title: t("mapEvent.stateErased"), value: "erased" },
    ];
  },

  eventSortOptions() {
    return [
      { title: t("mapEvent.sortId"), value: "id" },
      { title: t("mapEvent.sortDistance"), value: "distance" },
      { title: t("mapEvent.sortName"), value: "name" },
    ];
  },
};
