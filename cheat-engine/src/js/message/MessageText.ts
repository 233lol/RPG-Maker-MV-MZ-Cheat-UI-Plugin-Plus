/* eslint-disable no-control-regex */
// 把 RPG Maker 的消息文本转换成可搜索、可展示的纯文本。
//
// 只处理引擎文档里公开的控制符；未知的控制符原样保留，绝不执行插件脚本，
// 也不调用任何 escape 求值器，避免历史面板意外触发游戏逻辑。
import { speakerPicture } from "./MessagePictures.js";

function actorRecord(game: any, id: number): any {
  const live = game.$gameActors && game.$gameActors._data;
  return (live && live[id]) || (game.$dataActors && game.$dataActors[id]);
}

function actorName(game: any, id: number): string {
  const actor = actorRecord(game, id);

  return actor
    ? String(
        typeof actor.name === "function"
          ? actor.name()
          : actor.name || actor._name || "",
      )
    : "";
}

function actorClassOf(game: any, actor: any): string {
  if (!actor) {
    return "";
  }

  try {
    if (typeof actor.currentClass === "function") {
      const current = actor.currentClass();
      if (current && current.name) {
        return String(current.name);
      }
    }
  } catch (error: any) {
    // 回退到数据库职业表
  }

  try {
    const classId = Number(
      typeof actor.classId === "function"
        ? actor.classId()
        : (actor._classId ?? actor.classId),
    );

    if (Number.isInteger(classId) && classId > 0) {
      return databaseName(game, "$dataClasses", classId);
    }
  } catch (error: any) {
    // 数据缺失时返回空串
  }

  return "";
}

function actorNicknameOf(actor: any): string {
  if (!actor) {
    return "";
  }

  try {
    if (typeof actor.nickname === "function") {
      return String(actor.nickname() || "");
    }
  } catch (error: any) {
    // 回退到内部字段
  }

  return String(actor._nickname || actor.nickname || "");
}

const NAME_TABLES: Record<string, string> = {
  NI: "$dataItems",
  NW: "$dataWeapons",
  NA: "$dataArmors",
  NS: "$dataSkills",
  NT: "$dataStates",
  NC: "$dataClasses",
  NE: "$dataEnemies",
};

const LONG_NAME_TABLES: Record<string, string> = {
  class: "$dataClasses",
  skill: "$dataSkills",
  item: "$dataItems",
  weapon: "$dataWeapons",
  armor: "$dataArmors",
  state: "$dataStates",
  enemy: "$dataEnemies",
  troop: "$dataTroops",
};

const ICON_NAME_TABLES: Record<string, string> = {
  II: "$dataItems",
  IW: "$dataWeapons",
  IA: "$dataArmors",
  IS: "$dataSkills",
  IT: "$dataStates",
};

function databaseRecord(game: any, table: string, id: number): any {
  const rows = game && game[table];
  const record = rows ? rows[id] : null;

  return record && typeof record === "object" ? record : null;
}

function databaseName(game: any, table: string, id: number): string {
  const record = databaseRecord(game, table, id);

  return record ? String(record.name || "") : "";
}

function databaseIconOnly(game: any, table: string, id: number): string {
  const record = databaseRecord(game, table, id);

  if (!record) {
    return "";
  }

  const icon = Math.max(0, Math.trunc(Number(record.iconIndex) || 0));

  return icon > 0 ? `[icon ${icon}]` : "";
}

function databaseIconName(game: any, table: string, id: number): string {
  const record = databaseRecord(game, table, id);

  if (!record || !record.name) {
    return "";
  }

  const icon = Math.max(0, Math.trunc(Number(record.iconIndex) || 0));

  return (icon > 0 ? `[icon ${icon}]` : "") + String(record.name);
}

function partyQuantity(game: any, table: string, id: number): string | null {
  const record = databaseRecord(game, table, id);

  if (!record) {
    return null;
  }

  try {
    const party = game.$gameParty;

    if (party && typeof party.numItems === "function") {
      return String(Number(party.numItems(record)) || 0);
    }
  } catch (error: any) {
    // 无法读取时保留原文
  }

  return null;
}

function lastGainedRecord(game: any): any {
  try {
    const party = game.$gameParty;

    if (party && typeof party.lastItem === "function") {
      return party.lastItem() || null;
    }
  } catch (error: any) {
    // 忽略异常
  }

  return null;
}

function lastGainedText(game: any, variant: string): string | null {
  const record = lastGainedRecord(game);

  if (!record || !record.name) {
    return null;
  }

  const mode = String(variant || "").toLowerCase();
  const icon = Math.max(0, Math.trunc(Number(record.iconIndex) || 0));

  if (mode === "icon") {
    return icon > 0 ? `[icon ${icon}]` : "";
  }

  if (mode === "name") {
    return String(record.name);
  }

  if (mode === "quantity") {
    try {
      const party = game.$gameParty;

      if (party && typeof party.numItems === "function") {
        return String(Number(party.numItems(record)) || 0);
      }
    } catch (error: any) {
      // 无法读取数量时保留原文
    }

    return null;
  }

  return (icon > 0 ? `[icon ${icon}]` : "") + String(record.name);
}

function troopMemberName(game: any, index: number): string {
  try {
    const troop = game.$gameTroop;
    const members =
      troop && typeof troop.members === "function" ? troop.members() : [];

    if (!Array.isArray(members) || index < 1 || index > members.length) {
      return "";
    }

    const member = members[index - 1];
    const enemyId = Number(
      typeof member?.enemyId === "function"
        ? member.enemyId()
        : member?._enemyId,
    );

    return enemyId > 0 ? databaseName(game, "$dataEnemies", enemyId) : "";
  } catch (error: any) {
    return "";
  }
}

function partyId(game: any, index: number): number {
  const ids = game.$gameParty && game.$gameParty._actors;
  return ids ? ids[index - 1] : 0;
}

function faceOf(actor: any): { faceName: string; faceIndex: number } {
  if (!actor) {
    return { faceName: "", faceIndex: 0 };
  }

  return {
    faceName: String(
      typeof actor.faceName === "function"
        ? actor.faceName()
        : actor.faceName || actor._faceName || "",
    ),
    faceIndex:
      Number(
        typeof actor.faceIndex === "function"
          ? actor.faceIndex()
          : actor.faceIndex || actor._faceIndex,
      ) || 0,
  };
}

export function playerMessageMetadata(game: any): {
  speaker: string;
  actorId: number;
  speakerIcon: number;
  pictureName: string;
  faceName: string;
  faceIndex: number;
} {
  const id = Number(partyId(game, 1)) || 0;
  const actor = actorRecord(game, id);

  return Object.assign(
    {
      speaker: actor ? actorName(game, id) || "Player" : "Player",
      actorId: actor ? id : 0,
      speakerIcon: 0,
      pictureName: "",
    },
    faceOf(actor),
  );
}

export type DecodedMessage = {
  text: string;
  speaker: string;
  speakerDisplay: string;
  speakerIcon: number;
  isHeading: boolean;
  face: { faceName: string; faceIndex: number } | null;
};

/**
 * Safe, bounded text-only conversion. Never invoke plugin escape evaluators.
 */
export function decodeMessage(
  game: any,
  raw: unknown,
  rendered: boolean = false,
): DecodedMessage {
  const esc = "\x1b";
  const literal = "\ue000";
  const prepare = (value: unknown) =>
    String(value).replace(/\\\\/g, literal).replace(/\\/g, esc);

  // Window_Message already converted escapes; remaining backslashes are literal.
  let text = rendered ? String(raw).replace(/\\/g, literal) : prepare(raw);
  let face: { faceName: string; faceIndex: number } | null = null;

  if (!rendered) {
    for (let i = 0; i < 4; i++) {
      const next = text.replace(/\x1bV\[(\d+)\]/gi, (match, id) => {
        const vars = game.$gameVariables;

        return vars && typeof vars.value === "function"
          ? prepare(vars.value(Number(id)))
          : match;
      });

      if (next === text) {
        break;
      }

      text = next.slice(0, 100000);
    }

    text = text.replace(
      /\x1bN\[(\d+)\]/gi,
      (match, id) => actorName(game, Number(id)) || match,
    );
    text = text.replace(
      /\x1bP\[(\d+)\]/gi,
      (match, index) => actorName(game, partyId(game, Number(index))) || match,
    );
    text = text.replace(/\x1bG\b/gi, () =>
      game.$dataSystem ? String(game.$dataSystem.currencyUnit || "") : "G",
    );

    // 常见插件扩展：\ActorName[n] / \Var[n] / \PartyName[n] 等。
    text = text.replace(
      /\x1b(?:ActorName|Actor|ACTORNAME|ACTOR)\[(\d+)\]/gi,
      (match, id) => actorName(game, Number(id)) || match,
    );
    text = text.replace(
      /\x1b(?:Variable|Var|VARIABLE)\[(\d+)\]/gi,
      (match, id) => {
        const vars = game.$gameVariables;

        return vars && typeof vars.value === "function"
          ? prepare(vars.value(Number(id)))
          : match;
      },
    );
    text = text.replace(
      /\x1b(?:PartyName|Party|PARTYNAME)\[(\d+)\]/gi,
      (match, index) => actorName(game, partyId(game, Number(index))) || match,
    );
    text = text.replace(/\x1b(?:Currency|CURRENCY)\b/gi, () =>
      game.$dataSystem ? String(game.$dataSystem.currencyUnit || "") : "G",
    );

    // YEP_MessageCore 的 actor / party 扩展：\AC[n] / \AN[n] / \PC[n] / \PN[n]。
    text = text.replace(/\x1bAC\[(\d+)\]/gi, (match, id) => {
      const actor = actorRecord(game, Number(id));
      return actorClassOf(game, actor) || match;
    });
    text = text.replace(/\x1bAN\[(\d+)\]/gi, (match, id) => {
      return actorNicknameOf(actorRecord(game, Number(id))) || match;
    });
    text = text.replace(/\x1bPC\[(\d+)\]/gi, (match, index) => {
      const actor = actorRecord(game, partyId(game, Number(index)));
      return actorClassOf(game, actor) || match;
    });
    text = text.replace(/\x1bPN\[(\d+)\]/gi, (match, index) => {
      return (
        actorNicknameOf(actorRecord(game, partyId(game, Number(index)))) ||
        match
      );
    });

    // VisuMZ_1_MessageCore 自定义代码：\ClassName[n] / \ItemName[n] /
    // \ItemIcon[n] / \Item[n] / \ItemQuantity[n] 等。
    text = text.replace(
      /\x1bTroop((?:Name)?Member(?:Name)?)\[(\d+)\]/gi,
      (match, variant, index) => {
        const id = Number(index);
        const name = troopMemberName(game, id);
        if (!name) {
          return match;
        }

        if (/name/i.test(String(variant || ""))) {
          return name;
        }

        const member = game.$gameTroop?.members?.()[id - 1];
        const enemyId = Number(
          typeof member?.enemyId === "function"
            ? member.enemyId()
            : member?._enemyId,
        );
        const iconName = databaseIconName(game, "$dataEnemies", enemyId);
        return iconName || name;
      },
    );
    text = text.replace(
      /\x1b(Class|Skill|Item|Weapon|Armor|State|Enemy|Troop)(Name|Icon|Quantity)?\[(\d+)\]/gi,
      (match, kind, variant, id) => {
        const key = String(kind).toLowerCase();
        const table = LONG_NAME_TABLES[key];
        const recordId = Number(id);

        if (!table) {
          return match;
        }

        const mode = String(variant || "").toLowerCase();

        if (mode === "quantity") {
          if (!["item", "weapon", "armor"].includes(key)) {
            return match;
          }

          const quantity = partyQuantity(game, table, recordId);
          return quantity !== null ? quantity : match;
        }

        if (!databaseRecord(game, table, recordId)) {
          return match;
        }

        if (mode === "icon") {
          return databaseIconOnly(game, table, recordId);
        }

        if (mode === "name") {
          return databaseName(game, table, recordId) || match;
        }

        return databaseIconName(game, table, recordId) || match;
      },
    );
    text = text.replace(
      /\x1bLastGainObj(Icon|Name|Quantity)?\b/gi,
      (match, variant) => {
        const value = lastGainedText(game, String(variant || ""));
        return value !== null ? value : match;
      },
    );

    // YEP_MessageCore / 同类插件：\ni[n] / \nw[n] / \ii[n] / \iw[n] 等。
    // 真实游戏消息里经常用它们输出道具 / 武器名称与图标。
    text = text.replace(
      /\x1b(NI|NW|NA|NS|NT|NC|NE)\[(\d+)\]/gi,
      (match, code, id) => {
        const table = NAME_TABLES[String(code).toUpperCase()];
        const name = table ? databaseName(game, table, Number(id)) : "";

        return name || match;
      },
    );
    text = text.replace(
      /\x1b(II|IW|IA|IS|IT)\[(\d+)\]/gi,
      (match, code, id) => {
        const table = ICON_NAME_TABLES[String(code).toUpperCase()];
        const name = table ? databaseIconName(game, table, Number(id)) : "";

        return name || match;
      },
    );

    // GALV_MessageStyles 的 \pop[x] 只控制窗口位置，不参与文本显示。
    text = text.replace(/\x1bPOP\[[^\]]*\]/gi, "");

    // 插件自定义脸图：\Face[name,index] / \FACE[name,index] /
    // \ChangeFace<name,index> / \Face<name,index>
    text = text.replace(
      /\x1b(?:Face|FACE)\[([^,\]]+)(?:,(\d+))?\]/gi,
      (_match, name, index) => {
        face = {
          faceName: String(name || "").trim(),
          faceIndex: Math.max(0, Math.min(7, Number(index) || 0)),
        };
        return "";
      },
    );
    text = text.replace(
      /\x1b(?:ChangeFace|Face)<([^,>]+)(?:,(\d+))?>/gi,
      (_match, name, index) => {
        face = {
          faceName: String(name || "").trim(),
          faceIndex: Math.max(0, Math.min(7, Number(index) || 0)),
        };
        return "";
      },
    );
  }

  let speaker = "";
  let speakerDisplay = "";
  let speakerIcon = 0;
  let isHeading = false;

  // Termina uses an IconSet initial followed by the rest of the name in a header.
  const heading = text.match(
    /^[ \t]*\x1b>\x1bI\[(\d+)\]\x1b\}([^\r\n]*?)\x1b\{\x1b<[ \t]*(?:\r?\n|$)/i,
  );

  if (heading) {
    isHeading = true;
    speakerIcon = Number(heading[1] ?? 0);
    speaker = (heading[2] ?? "").trim();
    speakerDisplay = "[icon " + speakerIcon + "]" + speaker;
    text = text.slice((heading[0] ?? "").length);

    const matches: any[] = [];
    (game.$dataActors || []).forEach((actor: any, id: any) => {
      if (!actor) {
        return;
      }

      const name = actorName(game, id).trim();

      if (
        speaker.length >= 3 &&
        name.slice(1).toLocaleUpperCase() === speaker.toLocaleUpperCase()
      ) {
        matches.push(name);
      }
    });

    if (matches.length === 1) {
      speaker = matches[0];
      speakerIcon = 0;
    }
  }

  text = text.replace(
    /\x1bN(?:[DT])?(?:[1-5CR])?<([^>]*)>/gi,
    (_match, name) => {
      speaker = name;
      return "";
    },
  );

  text = text.replace(/\x1b([AP])F\[(\d+)\]/gi, (_match, kind, id) => {
    face = faceOf(
      actorRecord(
        game,
        kind.toUpperCase() === "P" ? partyId(game, Number(id)) : Number(id),
      ),
    );
    return "";
  });

  // VisuMZ_1_MessageCore 的脸图代码：\ActorFace[n] / \PartyFace[n] /
  // \FaceIndex[n]。
  text = text.replace(/\x1b(?:ActorFace|PartyFace)\[(\d+)\]/gi, (match, id) => {
    const actor = actorRecord(
      game,
      match.toLowerCase().startsWith("\x1bpartyface")
        ? partyId(game, Number(id))
        : Number(id),
    );

    if (!actor) {
      return match;
    }

    const nextFace = faceOf(actor);
    if (nextFace.faceName) {
      face = nextFace;
    }
    return "";
  });
  text = text.replace(/\x1bFaceIndex\[(\d+)\]/gi, (_match, index) => {
    const nextIndex = Math.max(0, Math.min(7, Number(index) || 0));

    if (face) {
      face = { ...face, faceIndex: nextIndex };
      return "";
    }

    try {
      const message = game.$gameMessage;
      const name =
        message &&
        (typeof message.faceName === "function"
          ? message.faceName()
          : message._faceName);

      if (name) {
        face = { faceName: String(name), faceIndex: nextIndex };
      }
    } catch (error: any) {
      // 没有当前脸图时忽略
    }

    return "";
  });

  const clean = (value: string) =>
    value
      .replace(
        /\x1b(?:C|FS|FN|OC|OW|PX|PY|S|W|POP|TextDelay|OutlineColor|OutlineWidth)\[[^\]]*\]/gi,
        "",
      )
      .replace(
        /\x1b(?:FontChange|HexColor|OutlineHexColor|WindowMoveTo|WindowMoveBy)<[^>]*>/gi,
        "",
      )
      .replace(
        /\x1b(?:FR|FB|FI|MSGCORE\[[^\]]*\]|ResetFont|ResetColor|NormalBG|DimBG|TransparentBG|WindowReset|BOLD|ITALIC|CASING|COLORLOCK|PREVCOLOR|TEXTALIGNMENT|WrapBreak|WrapJpBreak)/gi,
        "",
      )
      .replace(/\x1b(?:I|Icon|ICON)\[(\d+)\]/gi, "[icon $1]")
      .replace(/\x1b[{}$.|!><^]/g, "")
      .replace(/<\/?WordWrap>/gi, "")
      .replace(/<(?:br|line break)>/gi, "\n")
      .replace(/\x1b/g, "\\")
      .replace(/\ue000/g, "\\");

  return {
    text: clean(text),
    speaker: clean(speaker),
    speakerDisplay: clean(speakerDisplay),
    speakerIcon,
    isHeading,
    face,
  };
}

export type MessageMetadata = {
  speaker: string;
  speakerDisplay: string;
  faceName: string;
  faceIndex: number;
  actorId: number;
  speakerIcon: number;
  pictureName: string;
};

export function messageMetadata(
  game: any,
  queue: any,
  decoded: DecodedMessage,
  previous: any,
  displayedName?: unknown,
): MessageMetadata {
  const previousName =
    typeof previous === "string"
      ? previous
      : (previous && previous.speaker) || "";
  const explicit =
    displayedName !== undefined
      ? displayedName
      : typeof queue.speakerName === "function"
        ? queue.speakerName()
        : queue._speakerName;
  const name =
    typeof queue.faceName === "function" ? queue.faceName() : queue._faceName;
  const index =
    typeof queue.faceIndex === "function"
      ? queue.faceIndex()
      : queue._faceIndex;
  let face = decoded.face || {
    faceName: String(name || ""),
    faceIndex: Math.max(0, Math.min(7, Number(index) || 0)),
  };
  const explicitDecoded =
    explicit &&
    (typeof explicit === "object" ? explicit : decodeMessage(game, explicit));
  let speaker = explicitDecoded
    ? explicitDecoded.speaker || explicitDecoded.text
    : decoded.speaker || previousName;
  const speakerIcon = explicitDecoded
    ? explicitDecoded.speakerIcon || 0
    : decoded.speaker
      ? decoded.speakerIcon || 0
      : (previous && previous.speakerIcon) || 0;
  const actorMatches: any[] = [];

  (game.$dataActors || []).forEach((actor: any, id: any) => {
    if (!actor) {
      return;
    }

    const candidate = faceOf(actorRecord(game, id));

    if (
      speaker
        ? !speakerIcon &&
          actorName(game, id).trim().toLocaleUpperCase() ===
            speaker.trim().toLocaleUpperCase()
        : face.faceName &&
          candidate.faceName === face.faceName &&
          candidate.faceIndex === face.faceIndex
    ) {
      actorMatches.push(id);
    }
  });

  if (!speaker && face.faceName) {
    const matches: any[] = [];
    (game.$dataActors || []).forEach((actor: any, id: any) => {
      if (!actor) {
        return;
      }

      const candidate = faceOf(actorRecord(game, id));

      if (
        candidate.faceName === face.faceName &&
        candidate.faceIndex === face.faceIndex
      ) {
        matches.push(actorName(game, id));
      }
    });

    if (matches.length === 1) {
      speaker = matches[0];
    }
  }

  const actorId = actorMatches.length === 1 ? actorMatches[0] : 0;

  if (!face.faceName && actorId) {
    face = faceOf(actorRecord(game, actorId));
  }

  return {
    speaker: String(speaker),
    speakerDisplay:
      (explicitDecoded && explicitDecoded.speakerDisplay) ||
      (decoded.speaker === speaker && decoded.speakerDisplay) ||
      (previous && previous.speaker === speaker && previous.speakerDisplay) ||
      "",
    faceName: face.faceName,
    faceIndex: face.faceIndex,
    actorId,
    speakerIcon,
    pictureName: !face.faceName ? speakerPicture(game, speaker) : "",
  };
}
