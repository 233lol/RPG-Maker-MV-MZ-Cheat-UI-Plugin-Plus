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

    // 插件自定义脸图：\Face[name,index] / \FACE[name,index]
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

  const clean = (value: string) =>
    value
      .replace(/\x1b(?:C|FS|FN|OC|OW|PX|PY|S|W)\[[^\]]*\]/gi, "")
      .replace(/\x1b(?:I|Icon|ICON)\[(\d+)\]/gi, "[icon $1]")
      .replace(/\x1b[{}$.|!><^]/g, "")
      .replace(/<\/?(?:WordWrap|br)>/gi, (tag) => (/br/i.test(tag) ? "\n" : ""))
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
