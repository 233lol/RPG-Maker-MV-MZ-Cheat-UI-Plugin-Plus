import { t } from "./strings.js";

export const CHAR_TO_CODE: Record<string, number> = {
  Backspace: 8,
  Tab: 9,
  Enter: 13,
  Shift: 16,
  Ctrl: 17,
  Alt: 18,
  "Pause/Break": 19,
  CapsLock: 20,
  Esc: 27,
  Space: 32,
  PageUp: 33,
  PageDown: 34,
  End: 35,
  Home: 36,
  Left: 37,
  Up: 38,
  Right: 39,
  Down: 40,
  Insert: 45,
  Delete: 46,
  0: 48,
  1: 49,
  2: 50,
  3: 51,
  4: 52,
  5: 53,
  6: 54,
  7: 55,
  8: 56,
  9: 57,
  A: 65,
  B: 66,
  C: 67,
  D: 68,
  E: 69,
  F: 70,
  G: 71,
  H: 72,
  I: 73,
  J: 74,
  K: 75,
  L: 76,
  M: 77,
  N: 78,
  O: 79,
  P: 80,
  Q: 81,
  R: 82,
  S: 83,
  T: 84,
  U: 85,
  V: 86,
  W: 87,
  X: 88,
  Y: 89,
  Z: 90,
  Meta: 91,
  RightClick: 93,
  Numpad0: 96,
  Numpad1: 97,
  Numpad2: 98,
  Numpad3: 99,
  Numpad4: 100,
  Numpad5: 101,
  Numpad6: 102,
  Numpad7: 103,
  Numpad8: 104,
  Numpad9: 105,
  "Numpad*": 106,
  "Numpad+": 107,
  "Numpad-": 109,
  "Numpad.": 110,
  "Numpad/": 111,
  F1: 112,
  F2: 113,
  F3: 114,
  F4: 115,
  F5: 116,
  F6: 117,
  F7: 118,
  F8: 119,
  F9: 120,
  F10: 121,
  F11: 122,
  F12: 123,
  NumLock: 144,
  ScrollLock: 145,
  MyComputer: 182,
  MyCalculator: 183,
  ";": 186,
  "=": 187,
  ",": 188,
  "-": 189,
  ".": 190,
  "/": 191,
  "`": 192,
  "[": 219,
  "\\": 220,
  "]": 221,
  "'": 222,
};

const CHAR_TO_CODE_LOWERCASE: Record<string, number> = {};

for (const key of Object.keys(CHAR_TO_CODE)) {
  const code = CHAR_TO_CODE[key];

  if (code !== undefined) {
    CHAR_TO_CODE_LOWERCASE[key.toLowerCase()] = code;
  }
}

const CODE_TO_CHAR_LOWERCASE: Record<number, string> = {};

for (const key of Object.keys(CHAR_TO_CODE_LOWERCASE)) {
  const code = CHAR_TO_CODE_LOWERCASE[key];

  if (code !== undefined) {
    CODE_TO_CHAR_LOWERCASE[code] = key;
  }
}

// 92 是 Chromium 下右侧 Meta/Win；左右两个 Meta 都按组合键处理，
// 否则 92 会走普通按键分支，asString 无法表示，还会让 meta 状态残留。
const COMBINING_KEY_CODES = new Set([17, 18, 16, 91, 92]);

export const UNASSIGNED_KEY_CODE = 256;
export const MAX_KEY_CODE = UNASSIGNED_KEY_CODE;

export class Key {
  code: number;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;

  constructor(
    code: number,
    ctrl: boolean,
    alt: boolean,
    shift: boolean,
    meta: boolean,
  ) {
    this.code = code;
    this.ctrl = ctrl;
    this.alt = alt;
    this.shift = shift;
    this.meta = meta;
  }

  static createEmpty(): Key {
    return new Key(UNASSIGNED_KEY_CODE, false, false, false, false);
  }

  static fromKey(key: Key): Key {
    return new Key(key.code, key.ctrl, key.alt, key.shift, key.meta);
  }

  static fromString(text: string): Key {
    if (!text || text === "") {
      return Key.createEmpty();
    }

    // 过滤空 token：兼容旧版本 asString 可能写出的 "ctrl " 这类尾随空格
    const keys = text
      .toLowerCase()
      .split(" ")
      .map((key) => key.trim())
      .filter((key) => key.length > 0);

    if (keys.length === 0) {
      return Key.createEmpty();
    }

    let code: number | null = null;
    let ctrl = false;
    let alt = false;
    let shift = false;
    let meta = false;

    for (const key of keys) {
      switch (key) {
        case "ctrl":
          ctrl = true;
          break;
        case "alt":
          alt = true;
          break;
        case "shift":
          shift = true;
          break;
        case "meta":
          meta = true;
          break;
        default:
          if (code !== null) {
            throw Error(t("shortcut.multipleMainKeys"));
          }
          if (!Object.hasOwnProperty.call(CHAR_TO_CODE_LOWERCASE, key)) {
            throw Error(t("shortcut.unknownKey", { key }));
          }
          code = CHAR_TO_CODE_LOWERCASE[key] ?? null;
      }
    }

    // if combining key alone, assign code to UNASSIGNED_KEY_CODE
    if (code === null) {
      code = UNASSIGNED_KEY_CODE;
    }

    return new Key(code, ctrl, alt, shift, meta);
  }

  static fromEvent(e: KeyboardEvent): Key {
    if (COMBINING_KEY_CODES.has(e.keyCode)) {
      return Key._fromCombiningAloneEvent(e);
    }

    return new Key(e.keyCode, e.ctrlKey, e.altKey, e.shiftKey, e.metaKey);
  }

  static _fromCombiningAloneEvent(e: KeyboardEvent): Key {
    return new Key(
      UNASSIGNED_KEY_CODE,
      e.keyCode === 17 || e.ctrlKey,
      e.keyCode === 18 || e.altKey,
      e.keyCode === 16 || e.shiftKey,
      e.keyCode === 91 || e.metaKey,
    );
  }

  // code 能否被 asString / fromString 无损表示。
  // 组合键（code 未分配）也视为可表示。
  isRepresentable(): boolean {
    return (
      this.code === UNASSIGNED_KEY_CODE ||
      CODE_TO_CHAR_LOWERCASE[this.code] !== undefined
    );
  }

  isEmpty(): boolean {
    return (
      this.code === UNASSIGNED_KEY_CODE &&
      !this.ctrl &&
      !this.alt &&
      !this.shift &&
      !this.meta
    );
  }

  /**
   * is code = ctrl, alt, shift, meta?
   */
  isCombiningKey(): boolean {
    return this.code === UNASSIGNED_KEY_CODE && !this.isEmpty();
  }

  equals(key: Key): boolean {
    return (
      this.constructor === key.constructor &&
      this.code === key.code &&
      this.ctrl === key.ctrl &&
      this.alt === key.alt &&
      this.shift === key.shift &&
      this.meta === key.meta
    );
  }

  contains(key: Key): boolean {
    return (
      this.constructor === key.constructor &&
      (!key.ctrl || this.ctrl) &&
      (!key.alt || this.alt) &&
      (!key.shift || this.shift) &&
      (!key.meta || this.meta) &&
      (key.isCombiningKey() || key.code === this.code)
    );
  }

  countPressingKeys(): number {
    let cnt = 0;
    if (this.code !== UNASSIGNED_KEY_CODE) cnt += 1;
    if (this.ctrl) cnt += 1;
    if (this.alt) cnt += 1;
    if (this.shift) cnt += 1;
    if (this.meta) cnt += 1;
    return cnt;
  }

  /**
   * deprecated
   */
  check(e: KeyboardEvent): boolean {
    return (
      this.ctrl === e.ctrlKey &&
      this.alt === e.altKey &&
      this.shift === e.shiftKey &&
      this.meta === e.metaKey &&
      this.code === e.keyCode
    );
  }

  asStringArray(): string[] {
    if (this.isEmpty()) {
      return [];
    }

    const ret: string[] = [];

    if (this.ctrl) {
      ret.push("ctrl");
    }

    if (this.alt) {
      ret.push("alt");
    }

    if (this.shift) {
      ret.push("shift");
    }

    if (this.meta) {
      ret.push("meta");
    }

    if (this.code !== UNASSIGNED_KEY_CODE) {
      const name = CODE_TO_CHAR_LOWERCASE[this.code];

      // 未登记的 keyCode（PrintScreen / IME / ISO 额外键等）无法写进配置，
      // 直接跳过而不是 push undefined —— 否则 asDisplayString 会崩溃。
      if (name !== undefined) {
        ret.push(name);
      }
    }

    return ret;
  }

  adjustCombiningKey(e: KeyboardEvent): void {
    this.ctrl = e.ctrlKey;
    this.alt = e.altKey;
    this.shift = e.shiftKey;
    this.meta = e.metaKey;
  }

  add(keyCode: number): void {
    if (COMBINING_KEY_CODES.has(keyCode)) {
      this._setCombiningKey(keyCode, true);
      return;
    }

    this.code = keyCode;
  }

  remove(keyCode: number): void {
    if (COMBINING_KEY_CODES.has(keyCode)) {
      this._setCombiningKey(keyCode, false);
      return;
    }

    if (this.code === keyCode) {
      this.code = UNASSIGNED_KEY_CODE;
    }
  }

  _setCombiningKey(keyCode: number, flag: boolean): void {
    switch (keyCode) {
      case 17:
        this.ctrl = flag;
        break;
      case 18:
        this.alt = flag;
        break;
      case 16:
        this.shift = flag;
        break;
      case 91:
      case 92:
        this.meta = flag;
        break;
    }
  }

  capitalize(str: string): string {
    if (typeof str !== "string" || str.length === 0) {
      return "";
    } else if (str.length === 1) {
      return str.charAt(0).toUpperCase();
    }

    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  asString(): string {
    return this.asStringArray().join(" ");
  }

  asDisplayString(): string {
    return this.asStringArray()
      .map((str) => this.capitalize(str))
      .join(" + ");
  }
}
