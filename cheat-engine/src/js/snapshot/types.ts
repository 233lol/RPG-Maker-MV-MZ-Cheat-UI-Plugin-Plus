export type SnapshotActor = {
  name: string;
  nickname?: string;
  className?: string;
  classId: number;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  tp: number;
  params: number[];
  buffs?: number[];
  buffTurns?: number[];
  skills: string[];
  states: string[];
  equips: string[];
  equipSlots?: string[];
  faceName?: string;
  faceIndex?: number;
  characterName?: string;
  characterIndex?: number;
  battlerName?: string;
  plugin?: Record<string, unknown>;
};

export type SnapshotSelfSwitch = {
  name: string;
  value: boolean;
};

export type SnapshotMapEvent = {
  name: string;
  page: number;
  x: number;
  y: number;
  direction: number;
  erased: boolean;
  image: string;
  through: boolean;
  transparent: boolean;
  opacity: number;
  plugin?: Record<string, unknown>;
};

export type SnapshotVehicle = {
  mapId: number;
  mapName: string;
  x: number;
  y: number;
};

export type SnapshotLocation = {
  player: {
    mapId: number;
    mapName: string;
    x: number;
    y: number;
    direction: number;
    vehicle: string;
  };
  vehicles: Record<string, SnapshotVehicle>;
};

export type SnapshotPicture = {
  name: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  blendMode: number;
  angle: number;
};

export type SnapshotScreen = {
  timer: { working: boolean; seconds: number | null };
  weather: { type: number; power: number };
  tone: number[];
  brightness: number;
  pictures: Record<string, SnapshotPicture>;
};

export type SnapshotSystem = {
  battleCount: number;
  winCount: number;
  escapeCount: number;
  saveCount: number;
  saveEnabled: boolean;
  menuEnabled: boolean;
  encounterEnabled: boolean;
  formationEnabled: boolean;
};

export type SnapshotBattle = {
  inBattle: boolean;
  troopId: number;
};

export type SnapshotEnemy = {
  name: string;
  enemyId: number;
  hp: number;
  mp: number;
  tp: number;
  params: number[];
  states: string[];
  buffs: number[];
  buffTurns?: number[];
  hidden: boolean;
  plugin?: Record<string, unknown>;
};

export type SnapshotPluginValue = {
  name: string;
  value: unknown;
};

export type Snapshot = {
  version: number;
  id: string;
  name: string;
  description: string;
  createdAt: number;
  mapId: number;
  mapName: string;
  playtime: number;
  steps: number;
  gold: number;
  currencyUnit?: string;
  variables: Record<string, { name: string; value: unknown }>;
  switches: Record<string, { name: string; value: boolean }>;
  actors: Record<string, SnapshotActor>;
  party: number[];
  items: Record<
    string,
    {
      kind: "item" | "weapon" | "armor";
      id: number;
      name: string;
      amount: number;
    }
  >;
  selfSwitches?: Record<string, SnapshotSelfSwitch>;
  mapEvents?: Record<string, SnapshotMapEvent>;
  location?: SnapshotLocation;
  screen?: SnapshotScreen;
  system?: SnapshotSystem;
  battle?: SnapshotBattle;
  enemies?: Record<string, SnapshotEnemy>;
  plugins?: Record<string, SnapshotPluginValue>;
};

export type DiffKind = "added" | "removed" | "changed";

export type DiffGroupKey =
  | "variables"
  | "switches"
  | "events"
  | "actors"
  | "enemies"
  | "party"
  | "location"
  | "screen"
  | "plugins"
  | "items";

export type DiffBreakdown = {
  added: number;
  removed: number;
  changed: number;
};

export type DiffRow = {
  key: string;
  label: string;
  before: string;
  after: string;
  kind: DiffKind;
};

export type SnapshotDiff = {
  variables: DiffRow[];
  switches: DiffRow[];
  events: DiffRow[];
  actors: DiffRow[];
  enemies: DiffRow[];
  party: DiffRow[];
  location: DiffRow[];
  screen: DiffRow[];
  plugins: DiffRow[];
  items: DiffRow[];
  omitted: Record<DiffGroupKey, number>;
  breakdown: DiffBreakdown;
  notes: string[];
  total: number;
};

export const STORAGE_KEY = "data";
export const MAX_SNAPSHOTS = 30;
export const MAX_DIFF_ROWS = 200;
export const LEGACY_VERSION = 1;
export const VERSION = 2;
