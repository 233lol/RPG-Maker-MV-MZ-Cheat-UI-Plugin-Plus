// 交易卡风格的只读视图模型。
//
// 卡片只拿到纯文本 / 数字，不持有游戏数据库记录；任何一条异常记录都只会
// 让这张卡退化为“读取失败”，不会影响其它面板，也不会把实时的引擎对象
// 放进 Vue 的响应式代理里。

import {
  databaseParamNames,
  formatEffect,
  formatTrait,
  formatPercent,
  splitDetailText,
} from "../database/DatabaseDetails.js";
import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";

export type TcgKind = "item" | "weapon" | "armor" | "skill" | "class";
export type TcgTone = "positive" | "negative" | "neutral" | "cost";

export type TcgStat = { label: string; value: string; tone: TcgTone };
export type TcgBadge = { label: string; tone: TcgTone };
export type TcgFact = { label: string; value: string };
export type TcgRow = { label: string; value: string };
export type TcgSection = { title: string; text?: string; rows: TcgRow[] };

export type TcgRarity = {
  key: string;
  label: string;
  foil: boolean;
};

export type TcgCard = {
  kind: TcgKind;
  id: number;
  title: string;
  category: string;
  eyebrow: string;
  accent: string;
  accentLabel: string;
  rarity: TcgRarity | null;
  serial: string;
  description: string;
  stats: TcgStat[];
  badges: TcgBadge[];
  facts: TcgFact[];
  footer: string[];
  sections: TcgSection[];
};

const TABLES: Record<TcgKind, string> = {
  item: "$dataItems",
  weapon: "$dataWeapons",
  armor: "$dataArmors",
  skill: "$dataSkills",
  class: "$dataClasses",
};

const PARAM_FALLBACK = [
  "Max HP",
  "Max MP",
  "Attack",
  "Defense",
  "Magic",
  "Magic Defense",
  "Agility",
  "Luck",
];
const MAX_TEXT = 8192;
const MAX_SECTIONS = 12;
const MAX_ROWS = 80;
const MAX_ROW_TEXT = 190;
const MAX_BADGES = 6;

const ITEM_TYPES = {
  1: "items.typeRegular",
  2: "items.typeKey",
  3: "items.typeHiddenA",
  4: "items.typeHiddenB",
} as const;

const OCCASIONS: Record<number, string> = {
  0: "tcg.value.always",
  1: "tcg.value.battleOnly",
  2: "tcg.value.menuOnly",
  3: "tcg.value.never",
};

const SCOPES: Record<number, string> = {
  0: "tcg.scope.none",
  1: "tcg.scope.oneEnemy",
  2: "tcg.scope.allEnemies",
  3: "tcg.scope.oneAlly",
  4: "tcg.scope.allAllies",
  5: "tcg.scope.oneDeadAlly",
  6: "tcg.scope.allDeadAllies",
  7: "tcg.scope.user",
  8: "tcg.scope.oneAllyOrUser",
  9: "tcg.scope.allAlliesOrUser",
  10: "tcg.scope.oneDeadAlly",
  11: "tcg.scope.allDeadAllies",
};

const DAMAGE_TYPES: Record<number, string> = {
  1: "tcg.damageType.physicalHp",
  2: "tcg.damageType.magicalHp",
  3: "tcg.damageType.certainHp",
  4: "tcg.damageType.physicalMp",
  5: "tcg.damageType.magicalMp",
  6: "tcg.damageType.certainMp",
};

const HIT_TYPES: Record<number, string> = {
  0: "tcg.hitType.certain",
  1: "tcg.hitType.physical",
  2: "tcg.hitType.magical",
};

const RARITY_KEYS = ["common", "uncommon", "rare", "epic", "legendary"];
const ACCENTS = [
  "vital",
  "relic",
  "quest",
  "might",
  "guard",
  "accessory",
  "arcane",
  "legacy",
];

function tk(key: string, params?: Record<string, unknown>): string {
  return t(key as TranslationKey, params || {});
}

function bounded(value: unknown, maximum: number): string {
  if (value === undefined || value === null) {
    return "";
  }

  const text = String(value).trim();

  return text.length > maximum ? text.slice(0, maximum) : text;
}

function numberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
}

function systemValue(game: any, key: string, index: number): string {
  const list = game && game.$dataSystem && game.$dataSystem[key];

  return list && list[index] ? String(list[index]) : "";
}

function systemName(game: any, key: string, index: number): string {
  return systemValue(game, key, index) || `#${index}`;
}

function metaValue(record: any, tag: string): string {
  const meta = record && record.meta;

  if (meta && typeof meta === "object") {
    for (const key of Object.keys(meta)) {
      if (key.toLowerCase() !== tag.toLowerCase()) {
        continue;
      }

      const value = meta[key];

      if (typeof value === "string") {
        return bounded(value, 120);
      }

      if (typeof value === "number") {
        return String(value);
      }
    }
  }

  const note = record && typeof record.note === "string" ? record.note : "";

  if (!note) {
    return "";
  }

  const match = new RegExp(`<${tag}:([^>]*)>`, "i").exec(note);

  return match ? bounded(match[1], 120) : "";
}

function descriptionOf(record: any): string {
  return bounded(
    (record && record.description) || metaValue(record, "description") || "",
    MAX_TEXT,
  );
}

function readRarity(record: any): TcgRarity | null {
  const raw =
    metaValue(record, "rarity") ||
    metaValue(record, "grade") ||
    metaValue(record, "tier");

  if (!raw) {
    return null;
  }

  let key = raw.toLowerCase().replace(/[^a-z]/g, "");
  const numeric = parseInt(raw, 10);

  if (!RARITY_KEYS.includes(key)) {
    key =
      numeric >= 1 && numeric <= 5 ? (RARITY_KEYS[numeric - 1] as string) : "";
  }

  if (!key) {
    return null;
  }

  return {
    key,
    label: tk(`tcg.rarity.${key}`),
    foil:
      key === "epic" ||
      key === "legendary" ||
      !!metaValue(record, "holo") ||
      !!metaValue(record, "foil"),
  };
}

function lookup(keyMap: Record<number, string>, code: number): string {
  return keyMap[code] ? tk(keyMap[code]) : "";
}

function itemTypeLabel(id: number): string {
  return lookup(ITEM_TYPES, id) || tk("tcg.kind.item");
}

function occasionLabel(code: number): string {
  return lookup(OCCASIONS, code) || tk("tcg.value.always");
}

function scopeLabel(code: number): string {
  return lookup(SCOPES, code) || "";
}

function damageTypeLabel(code: number): string {
  return lookup(DAMAGE_TYPES, code) || "";
}

function hitTypeLabel(code: number): string {
  return lookup(HIT_TYPES, code) || tk("tcg.hitType.certain");
}

function currency(game: any): string {
  const unit = game && game.$dataSystem && game.$dataSystem.currencyUnit;

  return unit ? String(unit) : "G";
}

function sellText(game: any, record: any): string {
  const price = numberValue(record && record.price, 0);

  return price > 0 ? `${Math.floor(price / 2)} ${currency(game)}` : "";
}

function priceText(game: any, record: any): string {
  const price = numberValue(record && record.price, 0);

  return price > 0 ? `${price} ${currency(game)}` : "";
}

function recoveryText(value1: unknown, value2: unknown): string {
  const ratio = numberValue(value1, 0);
  const flat = numberValue(value2, 0);
  let text = ratio ? formatPercent(ratio) : "";

  if (flat) {
    text += `${text ? " + " : "+"}${flat}`;
  }

  return text || "0";
}

function isAccessory(game: any, record: any): boolean {
  const etype = numberValue(record && record.etypeId, 0);
  const slot = systemValue(game, "equipTypes", etype).toLowerCase();
  const type = systemValue(
    game,
    "armorTypes",
    numberValue(record && record.atypeId, 0),
  ).toLowerCase();

  return etype === 5 || slot.includes("accessor") || type.includes("accessor");
}

function categoryFor(game: any, kind: TcgKind, record: any): string {
  if (kind === "item") {
    return itemTypeLabel(numberValue(record && record.itypeId, 1));
  }

  if (kind === "weapon") {
    return systemName(game, "weaponTypes", numberValue(record.wtypeId, 0));
  }

  if (kind === "armor") {
    if (isAccessory(game, record)) {
      return tk("tcg.badge.accessory");
    }

    return systemName(game, "armorTypes", numberValue(record.atypeId, 0));
  }

  if (kind === "skill") {
    return systemName(game, "skillTypes", numberValue(record.stypeId, 1));
  }

  return tk("tcg.kind.class");
}

function accentFor(game: any, kind: TcgKind, record: any): string {
  if (kind === "item") {
    if (numberValue(record && record.itypeId, 1) === 2) {
      return "quest";
    }

    return record && record.consumable ? "vital" : "relic";
  }

  if (kind === "weapon") {
    return "might";
  }

  if (kind === "armor") {
    return isAccessory(game, record) ? "accessory" : "guard";
  }

  if (kind === "class") {
    return "legacy";
  }

  const damageType = numberValue(
    record && record.damage && record.damage.type,
    0,
  );

  if (damageType === 2 || damageType === 5) {
    return "arcane";
  }

  if (damageType === 1 || damageType === 4) {
    return "might";
  }

  return numberValue(record && record.stypeId, 0) === 2 ? "relic" : "arcane";
}

function stat(label: string, value: string, tone: TcgTone): TcgStat {
  return { label, value, tone };
}

function rowPair(text: string): TcgRow | null {
  const parsed = splitDetailText(bounded(text, MAX_ROW_TEXT));

  return parsed.value ? parsed : null;
}

function textRows(
  game: any,
  rows: any,
  formatter: (game: any, row: any) => string,
): TcgRow[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  const result: TcgRow[] = [];

  for (const row of rows) {
    if (!row || result.length >= MAX_ROWS) {
      continue;
    }

    try {
      const parsed = rowPair(formatter(game, row));

      if (parsed) {
        result.push(parsed);
      }
    } catch (error: any) {
      // 插件形状异常的特性 / 效果不应该隐藏卡片上的其它数据。
    }
  }

  return result;
}

function paramRows(game: any, record: any): TcgRow[] {
  const params = record && record.params;

  if (!Array.isArray(params)) {
    return [];
  }

  const names = databaseParamNames(game);
  const rows: TcgRow[] = [];

  for (let index = 0; index < params.length && index < 8; index++) {
    const value = params[index];

    if (Array.isArray(value)) {
      continue;
    }

    const numeric = numberValue(value, 0);

    if (!numeric) {
      continue;
    }

    rows.push({
      label: names[index] || PARAM_FALLBACK[index] || `#${index + 1}`,
      value: `${numeric > 0 ? "+" : ""}${numeric}`,
    });
  }

  return rows;
}

function effectTone(code: number): TcgTone {
  if (code === 11 || code === 12 || code === 13 || code === 22) {
    return "positive";
  }

  if (code === 31 || code === 42 || code === 43) {
    return "positive";
  }

  if (code === 21 || code === 32 || code === 33 || code === 34) {
    return "negative";
  }

  return "neutral";
}

function traitTone(row: any): TcgTone {
  const code = numberValue(row && row.code, 0);
  const value = numberValue(row && row.value, 0);

  if (code === 11 || code === 21) {
    return value >= 1 ? "positive" : "negative";
  }

  if (code === 13) {
    return value <= 1 ? "positive" : "negative";
  }

  if (code === 14 || code === 43 || code === 61 || code === 64) {
    return "positive";
  }

  if (code === 32 || code === 44 || code === 53 || code === 54 || code === 63) {
    return "negative";
  }

  return "neutral";
}

function effectBadges(game: any, record: any): TcgBadge[] {
  const badges: TcgBadge[] = [];
  const effects = record && record.effects;

  if (!Array.isArray(effects)) {
    return badges;
  }

  for (const effect of effects) {
    if (!effect || badges.length >= MAX_BADGES) {
      continue;
    }

    try {
      const text = formatEffect(game, effect);

      if (text) {
        badges.push({
          label: bounded(text, 48),
          tone: effectTone(numberValue(effect.code, 0)),
        });
      }
    } catch (error: any) {
      // 跳过异常效果
    }
  }

  return badges;
}

function traitBadges(game: any, record: any): TcgBadge[] {
  const badges: TcgBadge[] = [];
  const traits = record && record.traits;

  if (!Array.isArray(traits)) {
    return badges;
  }

  for (const row of traits) {
    if (!row || badges.length >= MAX_BADGES) {
      continue;
    }

    try {
      const text = formatTrait(game, row);

      if (text) {
        badges.push({
          label: bounded(text, 48),
          tone: traitTone(row),
        });
      }
    } catch (error: any) {
      // 跳过异常特性
    }
  }

  return badges;
}

function frontBadges(game: any, kind: TcgKind, record: any): TcgBadge[] {
  let badges: TcgBadge[] = [];

  if (kind === "item" || kind === "skill") {
    badges = badges.concat(effectBadges(game, record));
  }

  badges = badges.concat(traitBadges(game, record));

  if (
    !badges.length &&
    kind === "item" &&
    numberValue(record && record.itypeId, 1) === 2
  ) {
    badges.push({ label: tk("tcg.badge.keyItem"), tone: "positive" });
  }

  if (!badges.length && (kind === "weapon" || kind === "armor")) {
    badges.push({
      label: categoryFor(game, kind, record),
      tone: "neutral",
    });
  }

  return badges.slice(0, MAX_BADGES);
}

function statsFor(game: any, kind: TcgKind, record: any): TcgStat[] {
  try {
    return buildStats(game, kind, record);
  } catch (error: any) {
    return [];
  }
}

function priceStat(game: any, record: any): TcgStat | null {
  const text = priceText(game, record);

  return text ? stat(tk("tcg.stat.price"), text, "cost") : null;
}

function buildStats(game: any, kind: TcgKind, record: any): TcgStat[] {
  const stats: TcgStat[] = [];
  const effects = Array.isArray(record && record.effects) ? record.effects : [];

  if (kind === "item") {
    for (const effect of effects) {
      if (stats.length >= 1 || !effect) {
        continue;
      }

      if (effect.code === 11) {
        stats.push(
          stat(
            tk("tcg.stat.recovery"),
            recoveryText(effect.value1, effect.value2),
            "positive",
          ),
        );
      } else if (effect.code === 12) {
        stats.push(
          stat(
            tk("tcg.stat.mp"),
            recoveryText(effect.value1, effect.value2),
            "positive",
          ),
        );
      } else if (effect.code === 13) {
        stats.push(
          stat(
            tk("tcg.stat.tp"),
            `${numberValue(effect.value1, 0) > 0 ? "+" : ""}${numberValue(
              effect.value1,
              0,
            )}`,
            "positive",
          ),
        );
      }
    }

    const price = priceStat(game, record);

    if (price) {
      stats.push(price);
    }
  } else if (kind === "weapon" || kind === "armor") {
    const params = Array.isArray(record && record.params) ? record.params : [];
    const names = databaseParamNames(game);

    for (let index = 0; index < params.length && stats.length < 3; index++) {
      const value = numberValue(params[index], 0);

      if (!value) {
        continue;
      }

      stats.push(
        stat(
          names[index] || PARAM_FALLBACK[index] || `#${index + 1}`,
          `${value > 0 ? "+" : ""}${value}`,
          value > 0 ? "positive" : "negative",
        ),
      );
    }

    const price = priceStat(game, record);

    if (price) {
      stats.push(price);
    }
  } else if (kind === "skill") {
    const mpCost = numberValue(record && record.mpCost, 0);
    const tpCost = numberValue(record && record.tpCost, 0);

    if (mpCost > 0) {
      stats.push(stat(tk("tcg.stat.mp"), String(mpCost), "cost"));
    }

    if (tpCost > 0) {
      stats.push(stat(tk("tcg.stat.tp"), String(tpCost), "cost"));
    }

    const elementId = numberValue(
      record && record.damage && record.damage.elementId,
      0,
    );

    if (elementId > 0) {
      stats.push(
        stat(
          tk("tcg.stat.element"),
          systemValue(game, "elements", elementId) || `#${elementId}`,
          "neutral",
        ),
      );
    }

    const success = numberValue(record && record.successRate, 100);

    if (success < 100) {
      stats.push(stat(tk("tcg.stat.success"), `${success}%`, "neutral"));
    }

    const repeats = numberValue(record && record.repeats, 1);

    if (repeats > 1) {
      stats.push(stat(tk("tcg.stat.repeats"), String(repeats), "neutral"));
    }

    const damageType = numberValue(
      record && record.damage && record.damage.type,
      0,
    );

    if (damageType > 0) {
      stats.push(
        stat(
          tk("tcg.stat.kind"),
          damageTypeLabel(damageType) || `#${damageType}`,
          "neutral",
        ),
      );
    }
  } else {
    const growth = Array.isArray(record && record.params) ? record.params : [];
    const names = databaseParamNames(game);

    for (let index = 0; index < growth.length && stats.length < 2; index++) {
      const curve = growth[index];

      if (!Array.isArray(curve) || !curve.length) {
        continue;
      }

      const top = numberValue(curve[curve.length - 1], 0);

      if (!top) {
        continue;
      }

      stats.push(
        stat(
          names[index] || PARAM_FALLBACK[index] || `#${index + 1}`,
          String(top),
          "positive",
        ),
      );
    }

    const learnings = Array.isArray(record && record.learnings)
      ? record.learnings
      : [];

    if (learnings.length) {
      stats.push(
        stat(tk("tcg.stat.skills"), String(learnings.length), "neutral"),
      );
    }
  }

  return stats.slice(0, 3);
}

function animationName(game: any, id: number): string {
  const rows = game && game.$dataAnimations;

  return rows && rows[id] ? String(rows[id].name || "") : "";
}

function factsFor(game: any, kind: TcgKind, record: any): TcgFact[] {
  const facts: TcgFact[] = [];

  function add(label: string, value: unknown) {
    if (facts.length >= 6) {
      return;
    }

    if (value === undefined || value === null || value === "") {
      return;
    }

    facts.push({ label, value: bounded(value, 48) });
  }

  if (kind === "item") {
    add(
      tk("tcg.fact.consumable"),
      record.consumable ? tk("tcg.value.yes") : tk("tcg.value.no"),
    );
    add(
      tk("tcg.fact.occasion"),
      occasionLabel(numberValue(record.occasion, 0)),
    );

    if (numberValue(record.scope, 0) > 0) {
      add(tk("tcg.fact.scope"), scopeLabel(numberValue(record.scope, 0)));
    }

    if (record.hitType !== undefined) {
      add(tk("tcg.fact.hit"), hitTypeLabel(numberValue(record.hitType, 0)));
    }

    if (numberValue(record.speed, 0) !== 0) {
      add(tk("tcg.fact.speed"), String(numberValue(record.speed, 0)));
    }

    if (numberValue(record.successRate, 100) !== 100) {
      add(tk("tcg.fact.success"), `${numberValue(record.successRate, 100)}%`);
    }

    if (numberValue(record.repeats, 1) > 1) {
      add(tk("tcg.fact.repeats"), String(numberValue(record.repeats, 1)));
    }

    if (numberValue(record.tpGain, 0) > 0) {
      add(tk("tcg.fact.tpGain"), String(numberValue(record.tpGain, 0)));
    }

    add(tk("tcg.fact.sell"), sellText(game, record));
    add(tk("tcg.fact.animation"), animationName(game, record.animationId));
  } else if (kind === "weapon" || kind === "armor") {
    add(
      tk("tcg.fact.slot"),
      systemValue(game, "equipTypes", numberValue(record.etypeId, 0)),
    );
    add(tk("tcg.fact.type"), categoryFor(game, kind, record));
    add(tk("tcg.fact.sell"), sellText(game, record));
    add(tk("tcg.fact.animation"), animationName(game, record.animationId));
  } else if (kind === "skill") {
    if (numberValue(record.scope, 0) > 0) {
      add(tk("tcg.fact.scope"), scopeLabel(numberValue(record.scope, 0)));
    }

    add(
      tk("tcg.fact.occasion"),
      occasionLabel(numberValue(record.occasion, 0)),
    );

    if (record.hitType !== undefined) {
      add(tk("tcg.fact.hit"), hitTypeLabel(numberValue(record.hitType, 0)));
    }

    if (numberValue(record.speed, 0) !== 0) {
      add(tk("tcg.fact.speed"), String(numberValue(record.speed, 0)));
    }

    if (numberValue(record.successRate, 100) !== 100) {
      add(tk("tcg.fact.success"), `${numberValue(record.successRate, 100)}%`);
    }

    if (numberValue(record.repeats, 1) > 1) {
      add(tk("tcg.fact.repeats"), String(numberValue(record.repeats, 1)));
    }

    if (numberValue(record.tpGain, 0) > 0) {
      add(tk("tcg.fact.tpGain"), String(numberValue(record.tpGain, 0)));
    }

    add(tk("tcg.fact.animation"), animationName(game, record.animationId));
  } else {
    const exp = record && record.expParams;

    if (Array.isArray(exp)) {
      add(tk("tcg.fact.expBase"), String(numberValue(exp[0], 0)));
      add(tk("tcg.fact.expExtra"), String(numberValue(exp[1], 0)));
    }

    add(
      tk("tcg.fact.skills"),
      String(Array.isArray(record.learnings) ? record.learnings.length : 0),
    );
    add(
      tk("tcg.fact.traits"),
      String(Array.isArray(record.traits) ? record.traits.length : 0),
    );
  }

  return facts;
}

function section(title: string, rows: TcgRow[], text: string = ""): TcgSection {
  const result: TcgSection = { title, rows: [] };

  if (text) {
    result.text = bounded(text, MAX_TEXT);
  }

  result.rows = rows
    .filter((row) => !!row && row.value !== "")
    .slice(0, MAX_ROWS)
    .map((row) => ({
      label: bounded(row.label, 48),
      value: bounded(row.value, MAX_ROW_TEXT),
    }));

  return result;
}

function tradeRows(game: any, record: any): TcgRow[] {
  const rows: TcgRow[] = [];
  const price = priceText(game, record);

  if (price) {
    rows.push({ label: tk("tcg.fact.price"), value: price });
    rows.push({ label: tk("tcg.fact.sell"), value: sellText(game, record) });
  }

  return rows;
}

function itemSections(game: any, kind: TcgKind, record: any): TcgSection[] {
  const sections: TcgSection[] = [];
  const use: TcgRow[] = [];

  if (kind === "item") {
    use.push({
      label: tk("tcg.fact.type"),
      value: itemTypeLabel(numberValue(record.itypeId, 1)),
    });
    use.push({
      label: tk("tcg.fact.consumable"),
      value: record.consumable ? tk("tcg.value.yes") : tk("tcg.value.no"),
    });
    use.push({
      label: tk("tcg.fact.occasion"),
      value: occasionLabel(numberValue(record.occasion, 0)),
    });
  }

  const scope = scopeLabel(numberValue(record.scope, 0));

  if (scope && scope !== tk("tcg.scope.none")) {
    use.push({ label: tk("tcg.fact.scope"), value: scope });
  }

  if (kind === "weapon") {
    use.push({
      label: tk("tcg.fact.type"),
      value: systemValue(game, "weaponTypes", numberValue(record.wtypeId, 0)),
    });
  }

  if (kind === "armor") {
    use.push({
      label: tk("tcg.fact.type"),
      value: systemValue(game, "armorTypes", numberValue(record.atypeId, 0)),
    });
  }

  const etype = numberValue(record.etypeId, 0);

  if (etype > 0) {
    use.push({
      label: tk("tcg.fact.slot"),
      value: systemValue(game, "equipTypes", etype) || `#${etype}`,
    });
  }

  sections.push(
    section(
      kind === "item" ? tk("tcg.section.use") : tk("tcg.section.equipment"),
      use,
    ),
  );

  const params = paramRows(game, record);

  if (params.length) {
    sections.push(section(tk("tcg.section.parameters"), params));
  }

  const effects = textRows(game, record && record.effects, formatEffect);

  if (effects.length) {
    sections.push(section(tk("tcg.section.effects"), effects));
  }

  const traits = textRows(game, record && record.traits, formatTrait);

  if (traits.length) {
    sections.push(section(tk("tcg.section.traits"), traits));
  }

  const trade = tradeRows(game, record);

  if (trade.length) {
    sections.push(section(tk("tcg.section.trade"), trade));
  }

  return sections;
}

function skillSections(game: any, record: any): TcgSection[] {
  const sections: TcgSection[] = [];
  const skill: TcgRow[] = [];
  const stype = systemValue(game, "skillTypes", numberValue(record.stypeId, 0));

  if (stype) {
    skill.push({ label: tk("tcg.fact.type"), value: stype });
  }

  skill.push({
    label: tk("tcg.fact.occasion"),
    value: occasionLabel(numberValue(record.occasion, 0)),
  });

  const scope = scopeLabel(numberValue(record.scope, 0));

  if (record.scope !== undefined && scope) {
    skill.push({ label: tk("tcg.fact.scope"), value: scope });
  }

  const damage = (record && record.damage) || {};
  const damageType = numberValue(damage.type, 0);

  if (damageType > 0) {
    skill.push({
      label: tk("tcg.fact.damage"),
      value: damageTypeLabel(damageType) || `#${damageType}`,
    });
    skill.push({
      label: tk("tcg.fact.hit"),
      value: hitTypeLabel(
        numberValue(
          record.hitType === undefined ? damage.hitType : record.hitType,
          0,
        ),
      ),
    });
  }

  if (numberValue(record.mpCost, 0)) {
    skill.push({
      label: tk("tcg.stat.mp"),
      value: String(numberValue(record.mpCost, 0)),
    });
  }

  if (numberValue(record.tpCost, 0)) {
    skill.push({
      label: tk("tcg.stat.tp"),
      value: String(numberValue(record.tpCost, 0)),
    });
  }

  if (numberValue(record.tpGain, 0)) {
    skill.push({
      label: tk("tcg.fact.tpGain"),
      value: String(numberValue(record.tpGain, 0)),
    });
  }

  const success = numberValue(record.successRate, 100);

  if (success !== 100) {
    skill.push({
      label: tk("tcg.fact.success"),
      value: `${success}%`,
    });
  }

  const repeats = numberValue(record.repeats, 1);

  if (repeats > 1) {
    skill.push({
      label: tk("tcg.fact.repeats"),
      value: String(repeats),
    });
  }

  const speed = numberValue(record.speed, 0);

  if (speed !== 0) {
    skill.push({
      label: tk("tcg.fact.speed"),
      value: String(speed),
    });
  }

  const required: string[] = [];

  if (numberValue(record.requiredWtypeId1, 0)) {
    required.push(
      systemValue(game, "weaponTypes", numberValue(record.requiredWtypeId1, 0)),
    );
  }

  if (numberValue(record.requiredWtypeId2, 0)) {
    required.push(
      systemValue(game, "weaponTypes", numberValue(record.requiredWtypeId2, 0)),
    );
  }

  if (required.length) {
    skill.push({
      label: tk("tcg.section.equipment"),
      value: required.join(" / "),
    });
  }

  sections.push(section(tk("tcg.section.skill"), skill));

  if (damageType > 0) {
    const damageRows: TcgRow[] = [];
    const elementId = numberValue(damage.elementId, 0);

    if (elementId > 0) {
      damageRows.push({
        label: tk("tcg.fact.element"),
        value: systemValue(game, "elements", elementId) || `#${elementId}`,
      });
    }

    if (damage.formula) {
      damageRows.push({
        label: tk("tcg.fact.formula"),
        value: String(damage.formula),
      });
    }

    if (numberValue(damage.variance, 0) !== 0) {
      damageRows.push({
        label: tk("tcg.fact.variance"),
        value: `${numberValue(damage.variance, 0)}%`,
      });
    }

    if (damage.critical) {
      damageRows.push({
        label: tk("tcg.fact.critical"),
        value: tk("tcg.value.yes"),
      });
    }

    sections.push(section(tk("tcg.section.damage"), damageRows));
  }

  const effects = textRows(game, record && record.effects, formatEffect);

  if (effects.length) {
    sections.push(section(tk("tcg.section.effects"), effects));
  }

  const traits = textRows(game, record && record.traits, formatTrait);

  if (traits.length) {
    sections.push(section(tk("tcg.section.traits"), traits));
  }

  return sections;
}

function classSections(game: any, record: any): TcgSection[] {
  const sections: TcgSection[] = [];
  const growth = Array.isArray(record && record.params) ? record.params : [];
  const rows: TcgRow[] = [];
  const names = databaseParamNames(game);

  for (let index = 0; index < growth.length && index < 8; index++) {
    const curve = growth[index];

    if (!Array.isArray(curve) || !curve.length) {
      continue;
    }

    const first = numberValue(curve[1] === undefined ? curve[0] : curve[1], 0);
    const last = numberValue(curve[curve.length - 1], 0);

    if (!first && !last) {
      continue;
    }

    rows.push({
      label: names[index] || PARAM_FALLBACK[index] || `#${index + 1}`,
      value: `${first} → ${last}`,
    });
  }

  if (rows.length) {
    sections.push(section(tk("tcg.section.growth"), rows));
  }

  const exp = record && record.expParams;

  if (Array.isArray(exp) && exp.length >= 2) {
    sections.push(
      section(tk("tcg.section.expCurve"), [
        {
          label: tk("tcg.fact.expBase"),
          value: String(numberValue(exp[0], 0)),
        },
        {
          label: tk("tcg.fact.expExtra"),
          value: String(numberValue(exp[1], 0)),
        },
      ]),
    );
  }

  const learnings = Array.isArray(record && record.learnings)
    ? record.learnings
    : [];
  const learningRows: TcgRow[] = [];

  for (const learning of learnings) {
    if (!learning || learningRows.length >= 48) {
      continue;
    }

    const skillRows = game && game.$dataSkills;
    const skill =
      skillRows && skillRows[learning.skillId]
        ? String(skillRows[learning.skillId].name || "")
        : `#${learning.skillId}`;

    learningRows.push({
      label: `Lv ${numberValue(learning.level, 0)}`,
      value: bounded(skill, 80),
    });
  }

  if (learningRows.length) {
    if (learnings.length > learningRows.length) {
      learningRows.push({
        label: "",
        value: tk("tcg.badge.moreSkills", {
          count: learnings.length - learningRows.length,
        }),
      });
    }

    sections.push(section(tk("tcg.section.learnings"), learningRows));
  }

  const traits = textRows(game, record && record.traits, formatTrait);

  if (traits.length) {
    sections.push(section(tk("tcg.section.traits"), traits));
  }

  return sections;
}

function descriptionSection(record: any, kind: TcgKind): TcgSection | null {
  const description = descriptionOf(record);

  if (!description) {
    return null;
  }

  return section(
    kind === "class"
      ? tk("tcg.section.classDescription")
      : tk("tcg.section.description"),
    [],
    description,
  );
}

function buildTcgCard(game: any, kind: TcgKind, id: number): TcgCard | null {
  if (!game || !Object.prototype.hasOwnProperty.call(TABLES, kind)) {
    return null;
  }

  const table = game[TABLES[kind]];
  const record = table && table[id];

  if (!record || typeof record !== "object") {
    return null;
  }

  const title = bounded(record.name, 128) || `#${id}`;
  const accent = ACCENTS.includes(accentFor(game, kind, record))
    ? accentFor(game, kind, record)
    : "relic";
  const rarity = readRarity(record);
  const description = descriptionOf(record);
  const sections: TcgSection[] = [];
  const descriptionEntry = descriptionSection(record, kind);

  if (descriptionEntry) {
    sections.push(descriptionEntry);
  }

  if (kind === "skill") {
    sections.push(...skillSections(game, record));
  } else if (kind === "class") {
    sections.push(...classSections(game, record));
  } else {
    sections.push(...itemSections(game, kind, record));
  }

  return {
    kind,
    id,
    title,
    category: categoryFor(game, kind, record),
    eyebrow: tk(`tcg.kind.${kind}`),
    accent,
    accentLabel: tk(`tcg.accent.${accent}`),
    rarity,
    serial: tk("tcg.serial", { id: String(id).padStart(4, "0") }),
    description,
    stats: statsFor(game, kind, record),
    badges: frontBadges(game, kind, record),
    facts: factsFor(game, kind, record),
    footer: rarity ? [tk(`tcg.accent.${accent}`)] : [],
    sections: sections.slice(0, MAX_SECTIONS + 1),
  };
}

function fallbackCard(game: any, kind: TcgKind, id: number): TcgCard {
  let title = `#${id}`;

  try {
    const table = game && TABLES[kind] ? game[TABLES[kind]] : null;
    const record = table && table[id];

    if (record && record.name) {
      title = bounded(record.name, 128);
    }
  } catch (error: any) {
    // 保留只有编号的兜底卡片
  }

  return {
    kind,
    id,
    title,
    category: tk("tcg.kind.record"),
    eyebrow: tk(`tcg.kind.${kind}`),
    accent: "relic",
    accentLabel: tk("tcg.accent.relic"),
    rarity: null,
    serial: tk("tcg.serial", { id: String(id).padStart(4, "0") }),
    description: "",
    stats: [],
    badges: [],
    facts: [],
    footer: [],
    sections: [
      {
        title: tk("tcg.section.description"),
        text: tk("tcg.failed"),
        rows: [],
      },
    ],
  };
}

/**
 * 读取一张卡；单条记录失败时返回可展示的兜底卡，而不是抛给 Vue。
 */
export function readTcgCard(
  game: any,
  kind: TcgKind,
  id: number,
): TcgCard | null {
  try {
    return buildTcgCard(game, kind, id);
  } catch (error: any) {
    try {
      if (typeof console !== "undefined" && console.error) {
        console.error(
          `[Cheat] TCG card failed for ${kind} #${id}`,
          (error && error.stack) || error,
        );
      }
    } catch (logError: any) {
      // 记录日志本身失败时忽略
    }

    return fallbackCard(game, kind, id);
  }
}
