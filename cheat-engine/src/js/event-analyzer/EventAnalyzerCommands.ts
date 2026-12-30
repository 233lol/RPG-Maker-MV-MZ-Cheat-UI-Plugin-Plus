// RPG Maker MV / MZ 事件指令的展示信息与参数格式化。
//
// 指令名称沿用 RPG Maker 编辑器里的英文技术名词；分析器是开发向工具，
// 面板自身的界面文案仍然走 t()。

export const COMMAND_LABELS: Record<number, string> = {
  0: "End",
  101: "Show Text",
  102: "Show Choices",
  103: "Input Number",
  104: "Select Item",
  105: "Show Scrolling Text",
  108: "Comment",
  111: "Conditional Branch",
  112: "Loop",
  113: "Break Loop",
  115: "Exit Event Processing",
  117: "Call Common Event",
  118: "Label",
  119: "Jump to Label",
  121: "Control Switches",
  122: "Control Variables",
  123: "Control Self Switch",
  124: "Control Timer",
  125: "Change Gold",
  126: "Change Items",
  127: "Change Weapons",
  128: "Change Armors",
  129: "Change Party Member",
  132: "Change Battle BGM",
  133: "Change Victory ME",
  134: "Change Save Access",
  135: "Change Menu Access",
  136: "Change Encounter",
  137: "Change Formation Access",
  138: "Change Window Color",
  139: "Change Defeat ME",
  140: "Change Vehicle BGM",
  201: "Transfer Player",
  202: "Set Vehicle Location",
  203: "Set Event Location",
  204: "Scroll Map",
  205: "Set Movement Route",
  206: "Get on/off Vehicle",
  211: "Change Transparency",
  212: "Show Animation",
  213: "Show Balloon Icon",
  214: "Erase Event",
  216: "Change Player Followers",
  217: "Gather Followers",
  218: "Fadeout Screen",
  219: "Fadein Screen",
  220: "Tint Screen",
  221: "Flash Screen",
  222: "Shake Screen",
  223: "Set Weather Effect",
  224: "Change Map Name Display",
  225: "Change Tileset",
  230: "Wait",
  231: "Show Picture",
  232: "Move Picture",
  233: "Rotate Picture",
  234: "Tint Picture",
  235: "Erase Picture",
  236: "Set Weather",
  241: "Play BGM",
  242: "Fadeout BGM",
  243: "Save BGM",
  244: "Resume BGM",
  245: "Play BGS",
  246: "Fadeout BGS",
  247: "Play ME",
  248: "Play SE",
  249: "Stop SE",
  250: "Play Movie",
  261: "Plugin Command (MV)",
  281: "Change Map Name Display",
  283: "Change Tileset",
  284: "Change Battle Back",
  285: "Change Parallax",
  286: "Get Location Info",
  301: "Battle Processing",
  302: "Shop Processing",
  303: "Name Input Processing",
  311: "Change HP",
  312: "Change MP",
  313: "Change TP",
  314: "Recover All",
  315: "Change EXP",
  316: "Change Level",
  317: "Change Parameter",
  318: "Change Skill",
  319: "Change Equipment",
  320: "Change Name",
  321: "Change Class",
  322: "Change Actor Images",
  323: "Change Vehicle Image",
  324: "Change Nickname",
  325: "Change Profile",
  326: "Change TP",
  331: "Change Enemy HP",
  332: "Change Enemy MP",
  333: "Change Enemy TP",
  334: "Change Enemy State",
  335: "Enemy Recover All",
  336: "Enemy Appear",
  337: "Enemy Transform",
  338: "Show Battle Animation",
  339: "Force Action",
  340: "Abort Battle",
  341: "Show Battle Animation (all)",
  351: "Open Menu Screen",
  352: "Open Save Screen",
  353: "Game Over",
  354: "Return to Title Screen",
  355: "Script",
  356: "Plugin Command",
  357: "Plugin Command (args)",
  401: "Show Text (cont.)",
  402: "When [Choice]",
  403: "When Cancel",
  404: "End Choices",
  405: "Show Scrolling Text (cont.)",
  408: "Comment (cont.)",
  411: "Else",
  412: "End Branch",
  413: "End Loop",
  505: "Movement Route Step",
};

export const CONTINUATION_CODES = new Set([401, 405, 408, 505]);
export const BLOCK_END_CODES = new Set([411, 412, 413, 404, 403]);

const COMMAND_ICONS: Record<number, string> = {
  101: "mdi-message-text-outline",
  102: "mdi-format-list-bulleted",
  105: "mdi-message-text",
  108: "mdi-comment-outline",
  111: "mdi-source-branch",
  112: "mdi-repeat",
  113: "mdi-debug-step-out",
  115: "mdi-exit-run",
  117: "mdi-link-variant",
  118: "mdi-tag-outline",
  119: "mdi-arrow-right-bold",
  121: "mdi-toggle-switch",
  122: "mdi-variable",
  123: "mdi-toggle-switch-outline",
  124: "mdi-timer-outline",
  125: "mdi-cash",
  126: "mdi-flask-empty-plus",
  127: "mdi-sword",
  128: "mdi-shield-plus",
  129: "mdi-account-multiple-plus",
  201: "mdi-run-fast",
  203: "mdi-map-marker",
  205: "mdi-walk",
  212: "mdi-animation",
  213: "mdi-message-outline",
  214: "mdi-eraser",
  218: "mdi-weather-night",
  219: "mdi-white-balance-sunny",
  230: "mdi-timer-sand",
  231: "mdi-image",
  241: "mdi-music",
  247: "mdi-music-note",
  248: "mdi-volume-high",
  301: "mdi-sword-cross",
  302: "mdi-shopping",
  311: "mdi-heart",
  315: "mdi-star",
  316: "mdi-arrow-up-bold",
  318: "mdi-book-open-variant",
  319: "mdi-sword-cross",
  340: "mdi-cancel",
  351: "mdi-menu",
  352: "mdi-content-save",
  353: "mdi-skull",
  354: "mdi-home",
  355: "mdi-code-tags",
  356: "mdi-puzzle",
};

const DEFAULT_ICON = "mdi-chevron-right";

export function getCommandIcon(code: number): string {
  return COMMAND_ICONS[code] || DEFAULT_ICON;
}

export function getCommandLabel(code: number): string {
  return COMMAND_LABELS[code] || `Command ${code}`;
}

export function formatBranchCondition(params: any[], dataSystem?: any): string {
  const type = Number(params[0]);
  const sw = (id: number) =>
    (dataSystem && dataSystem.switches && dataSystem.switches[id]) ||
    `Switch ${id}`;
  const vr = (id: number) =>
    (dataSystem && dataSystem.variables && dataSystem.variables[id]) ||
    `Variable ${id}`;

  switch (type) {
    case 0:
      return `Switch [${params[1]}: ${sw(params[1])}] = ${
        params[2] === 0 ? "ON" : "OFF"
      }`;
    case 1: {
      const ops = ["==", ">=", "<=", ">", "<", "!="];
      return `Variable [${params[1]}: ${vr(params[1])}] ${
        ops[params[2]] || "=="
      } ${params[3] === 0 ? params[4] : `Var[${params[4]}: ${vr(params[4])}]`}`;
    }
    case 2:
      return `Self Switch [${params[1]}] = ${params[2] === 0 ? "ON" : "OFF"}`;
    case 3:
      return `Timer ${params[2] === 0 ? ">=" : "<="} ${params[1]} sec`;
    case 4:
      return `Actor [${params[1]}]: condition ${params[2]}`;
    case 5:
      return `Enemy [${params[1]}]: condition ${params[2]}`;
    case 6:
      return `Character [${params[1]}] faces direction ${params[2]}`;
    case 7:
      return `Gold ${[">=", "<=", "<"][params[2]] || ">="} ${params[1]}`;
    case 8:
      return `Item [${params[1]}] in inventory`;
    case 9:
      return `Weapon [${params[1]}] equipped`;
    case 10:
      return `Armor [${params[1]}] equipped`;
    case 11:
      return `Button [${params[1]}] is pressed`;
    case 12:
      return `Script: ${String(params[1] || "").substring(0, 50)}`;
    case 13:
      return `Vehicle [${params[1]}]: driving`;
    default:
      return `Condition type ${type}`;
  }
}

export function formatPageConditions(
  conditions: any,
  dataSystem?: any,
): string[] {
  if (!conditions) {
    return [];
  }

  const lines: any[] = [];
  const sw = (id: number) =>
    (dataSystem && dataSystem.switches && dataSystem.switches[id]) ||
    `Switch ${id}`;
  const vr = (id: number) =>
    (dataSystem && dataSystem.variables && dataSystem.variables[id]) ||
    `Variable ${id}`;

  if (conditions.switch1Valid) {
    lines.push(
      `Switch [${conditions.switch1Id}: ${sw(conditions.switch1Id)}] = ON`,
    );
  }

  if (conditions.switch2Valid) {
    lines.push(
      `Switch [${conditions.switch2Id}: ${sw(conditions.switch2Id)}] = ON`,
    );
  }

  if (conditions.variableValid) {
    lines.push(
      `Variable [${conditions.variableId}: ${vr(conditions.variableId)}] >= ${conditions.variableValue}`,
    );
  }

  if (conditions.selfSwitchValid) {
    lines.push(`Self Switch [${conditions.selfSwitchCh}] = ON`);
  }

  if (conditions.itemValid) {
    lines.push(`Item [${conditions.itemId}] in inventory`);
  }

  if (conditions.actorValid) {
    lines.push(`Actor [${conditions.actorId}] in party`);
  }

  return lines;
}

function formatPluginArgument(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return String(value);
  }

  if (typeof value !== "object") {
    return String(value);
  }

  try {
    return JSON.stringify(value);
  } catch (error) {
    return String(value);
  }
}

export function formatCommandLabel(
  cmd: { code: number; parameters?: any[]; textLines?: string[] },
  db: {
    getCommonEvent?: (id: number) => any;
    getBattleTroop?: (id: number) => any;
  } | null,
  _dataSystem?: any,
): string {
  const params = cmd.parameters || [];

  switch (cmd.code) {
    case 101: {
      const speaker = params[4] || "";
      const preview = (cmd.textLines || []).join(" ").substring(0, 60);
      const suffix = preview.length >= 60 ? "…" : "";
      return speaker
        ? `Show Text [${speaker}]: "${preview}${suffix}"`
        : `Show Text: "${preview}${suffix}"`;
    }
    case 102:
      return `Show Choices: [${(params[0] || []).join(" / ")}]`;
    case 117: {
      const ceId = params[0];
      const ce = db && db.getCommonEvent ? db.getCommonEvent(ceId) : null;
      return ce
        ? `Call Common Event [${ceId}: ${ce.name}]`
        : `Call Common Event [${ceId}]`;
    }
    case 301: {
      if (params[0] !== 0) {
        return "Battle Processing (Random Encounter)";
      }

      const troopId = params[1];
      const troop = db && db.getBattleTroop ? db.getBattleTroop(troopId) : null;
      return troop
        ? `Battle Processing → Troop [${troopId}: ${troop.name}]`
        : `Battle Processing → Troop [${troopId}]`;
    }
    case 355:
      return `Script: ${String(params[0] || "").substring(0, 60)}`;
    case 356:
      return `Plugin Command: ${String(params[0] || "").substring(0, 60)}`;
    case 357: {
      // MZ 的插件指令参数是 [插件名, 指令名, ...参数]。
      // 直接展示成 `Plugin.command(arg1, arg2)`，比通用的「Plugin Command (args)」
      // 更容易在真实游戏的事件树 / 全图检索里定位。
      const plugin = String(params[0] || "");
      const command = String(params[1] || "");
      const head =
        plugin && command ? `${plugin}.${command}` : plugin || command;
      const args = params.slice(2).map(formatPluginArgument);
      const text = args.length ? `${head} (${args.join(", ")})` : head;

      return `Plugin Command: ${text.substring(0, 120)}`;
    }
    default:
      return getCommandLabel(cmd.code);
  }
}
