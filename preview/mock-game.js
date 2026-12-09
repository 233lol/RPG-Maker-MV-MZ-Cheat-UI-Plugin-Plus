// @ts-check
// 浏览器 UI 预览用的假 RPG Maker 运行时。
//
// 只服务于 `preview/` 页面：提供面板启动、表格渲染和按钮文案需要的字段与方法，
// 不实现任何真实的战斗 / 存档 / 事件逻辑。所有值都是固定的演示数据。
//
// 约定：必须在 import 任何作弊模块之前调用 installMockGame(window)，
// 因为部分模块在加载阶段就会读取全局对象。

const ACTOR_NAMES = ["亚伦", "米拉", "赛斯", "露娜"];
const CLASS_NAMES = ["战士", "法师", "游侠", "牧师"];
const STATE_NAMES = ["中毒", "眩晕", "防御提升", "攻击提升", "沉默", "再生"];

/**
 * @param {Array<Record<string, any>>} entries
 * @returns {Array<any>}
 */
function dataList(entries) {
  return [
    null,
    ...entries.map((entry, index) => ({ id: index + 1, ...entry })),
  ];
}

/**
 * @param {string} text
 * @param {string} color
 * @param {number} width
 * @param {number} height
 * @param {number} [fontSize]
 * @returns {{ canvas: any, width: number, height: number, isReady: () => boolean, addLoadListener: (cb?: Function) => void } | null}
 */
function textCanvas(text, color, width, height, fontSize = 20) {
  try {
    if (typeof document === "undefined" || !document.createElement) {
      return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return null;
    }

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "#1b2430");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, width - 2, height - 2);

    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height / 2, width - 8);

    return {
      canvas,
      width,
      height,
      isReady: () => true,
      addLoadListener(callback) {
        if (typeof callback === "function") {
          callback();
        }
      },
    };
  } catch (error) {
    return null;
  }
}

/**
 * @returns {any}
 */
function createPlaceholderImageManager() {
  const cache = new Map();

  const cached = (key, factory) => {
    if (!cache.has(key)) {
      cache.set(key, factory());
    }

    return cache.get(key);
  };

  /**
   * @param {string} name
   * @param {number} index
   */
  const face = (name, index) =>
    cached(`face:${name}:${index}`, () => {
      const width = 576;
      const height = 288;
      const bitmap = textCanvas(name || "Face", "#2f6f8f", width, height, 28);

      if (!bitmap) {
        return null;
      }

      const ctx = bitmap.canvas.getContext("2d");

      if (ctx) {
        for (let row = 0; row < 2; row++) {
          for (let column = 0; column < 4; column++) {
            ctx.fillStyle =
              (row * 4 + column) % 2 === 0
                ? "rgba(255,255,255,0.08)"
                : "rgba(0,0,0,0.12)";
            ctx.fillRect(column * 144, row * 144, 142, 142);
            ctx.fillStyle = "rgba(255,255,255,0.75)";
            ctx.font = "bold 42px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(
              String(row * 4 + column),
              column * 144 + 72,
              row * 144 + 72,
            );
          }
        }
      }

      return bitmap;
    });

  return {
    loadFace(name) {
      return face(String(name || "Face"), 0);
    },
    loadPicture(name) {
      return cached(`picture:${name}`, () =>
        textCanvas(String(name || "Picture"), "#5b3f8f", 320, 240, 24),
      );
    },
    loadSystem(name) {
      return cached(`system:${name}`, () =>
        textCanvas(String(name || "System"), "#3f6f4f", 384, 384, 30),
      );
    },
    loadTileset(name) {
      return cached(`tileset:${name}`, () =>
        textCanvas(String(name || "Tileset"), "#4f4f3f", 768, 768, 40),
      );
    },
    loadCharacter(name) {
      return cached(`character:${name}`, () =>
        textCanvas(String(name || "Character"), "#8f5f3f", 288, 192, 24),
      );
    },
    loadEnemy(name) {
      return cached(`enemy:${name}`, () =>
        textCanvas(String(name || "Enemy"), "#8f3f3f", 256, 256, 24),
      );
    },
    isObjectCharacter() {
      return false;
    },
    isBigCharacter() {
      return false;
    },
  };
}

/**
 * @param {any} data
 * @param {number} id
 */
function makeState(data, id) {
  const source = (data.$dataStates && data.$dataStates[id]) || {};

  return {
    id,
    name: String(source.name || `状态 ${id}`),
    iconIndex: Number(source.iconIndex) || 0,
  };
}

/**
 * 假 Game_Actor：只覆盖作弊面板读写到的字段与方法。
 */
class MockGameActor {
  /**
   * @param {any} game
   * @param {number} actorId
   */
  constructor(game, actorId) {
    this._actorId = actorId;
    const base = game.$dataActors[actorId] || {};

    this._name = String(base.name || `角色 ${actorId}`);
    this._nickname = String(base.nickname || "");
    this._profile = String(base.profile || "");
    this._classId = Number(base.classId) || 1;
    this._level = Number(base.initialLevel) || 1;
    this._exp = 120;
    this._hp = 320;
    this._mp = 90;
    this._tp = 15;
    this._paramPlus = [0, 0, 0, 0, 0, 0, 0, 0];
    this._equips = [
      Array.isArray(base.equips) && base.equips[0] ? base.equips[0] : 0,
      Array.isArray(base.equips) && base.equips[1] ? base.equips[1] : 0,
      Array.isArray(base.equips) && base.equips[2] ? base.equips[2] : 0,
      0,
      0,
    ];
    this._skills = (base.skills || []).slice();
    this._states = (base.states || []).slice();
    this._game = game;
  }

  actorId() {
    return this._actorId;
  }

  name() {
    return this._name;
  }

  setName(value) {
    this._name = String(value ?? "");
  }

  nickname() {
    return this._nickname;
  }

  setNickname(value) {
    this._nickname = String(value ?? "");
  }

  profile() {
    return this._profile;
  }

  setProfile(value) {
    this._profile = String(value ?? "");
  }

  classId() {
    return this._classId;
  }

  currentClass() {
    return this._game.$dataClasses[this._classId] || null;
  }

  get level() {
    return this._level;
  }

  changeLevel(level) {
    this._level = Math.max(1, Math.floor(Number(level) || 1));
  }

  currentExp() {
    return this._exp;
  }

  changeExp(exp) {
    this._exp = Math.max(0, Math.floor(Number(exp) || 0));
  }

  get hp() {
    return this._hp;
  }

  set hp(value) {
    this._hp = Number(value) || 0;
  }

  get mp() {
    return this._mp;
  }

  set mp(value) {
    this._mp = Number(value) || 0;
  }

  get tp() {
    return this._tp;
  }

  set tp(value) {
    this._tp = Number(value) || 0;
  }

  get mhp() {
    return 600 + this._level * 20;
  }

  get mmp() {
    return 200 + this._level * 10;
  }

  maxTp() {
    return 100;
  }

  param(paramId) {
    const base = [120, 90, 80, 70, 60, 55, 50, 45][paramId] || 40;

    return base + this._level * 4 + (this._paramPlus[paramId] || 0);
  }

  paramBase(paramId) {
    const base = [100, 80, 70, 60, 50, 45, 40, 35][paramId] || 30;

    return base + this._level * 4;
  }

  paramGrowth() {
    return 2;
  }

  skills() {
    return this._skills.slice();
  }

  learnSkill(skillId) {
    if (!this._skills.includes(skillId)) {
      this._skills.push(skillId);
    }

    return true;
  }

  forgetSkill(skillId) {
    this._skills = this._skills.filter((id) => id !== skillId);
    return true;
  }

  states() {
    return this._states.map((id) => makeState(this._game, id));
  }

  stateIds() {
    return this._states.slice();
  }

  isStateAffected(stateId) {
    return this._states.includes(stateId);
  }

  addState(stateId) {
    if (!this.isStateAffected(stateId)) {
      this._states.push(stateId);
    }
  }

  removeState(stateId) {
    this._states = this._states.filter((id) => id !== stateId);
  }

  equips() {
    return this._equips.map((itemId, slot) => {
      if (itemId <= 0) {
        return null;
      }

      if (slot === 0) {
        return this._game.$dataWeapons[itemId] || null;
      }

      return this._game.$dataArmors[itemId] || null;
    });
  }

  equipSlots() {
    return [1, 2, 3, 4, 5];
  }

  canEquip(item) {
    return !!item;
  }

  changeEquip(slotId, item) {
    this._equips[slotId] = item ? Number(item.id) : 0;
  }

  forceChangeEquip(slotId, item) {
    this.changeEquip(slotId, item);
  }

  isEquipped(item) {
    return !!item && this._equips.includes(Number(item.id));
  }

  setHp(value) {
    this._hp = Math.max(0, Number(value) || 0);
  }

  setMp(value) {
    this._mp = Math.max(0, Number(value) || 0);
  }

  setTp(value) {
    this._tp = Math.max(0, Number(value) || 0);
  }

  gainHp(amount) {
    this._hp = Math.max(0, this._hp + (Number(amount) || 0));
  }

  gainMp(amount) {
    this._mp = Math.max(0, this._mp + (Number(amount) || 0));
  }

  gainTp(amount) {
    this._tp = Math.max(0, this._tp + (Number(amount) || 0));
  }

  hasSkill(skillId) {
    return this._skills.includes(skillId);
  }

  get battleMemberIndex() {
    return this._game.$gameParty._actors.indexOf(this._actorId);
  }

  setBattleMemberIndex() {}
}

/**
 * @param {number} x
 * @param {number} y
 * @param {{ id?: number, name?: string }} [options]
 */
function makeFollower(x, y, options = {}) {
  return {
    _x: x,
    _y: y,
    _realX: x * 48 + 24,
    _realY: y * 48 + 24,
    _direction: 2,
    actor() {
      return options.id ? { name: () => String(options.name || "") } : null;
    },
  };
}

/**
 * 构建整套演示数据与引擎桩，返回挂到 window 上的全局表。
 *
 * @returns {Record<string, any>}
 */
export function createMockGame() {
  const dataSystem = {
    gameTitle: "Cheat UI Preview",
    versionId: 9001,
    currencyUnit: "G",
    tileSize: 48,
    faceSize: 144,
    iconSize: 32,
    windowWidth: 816,
    windowHeight: 624,
    equipTypes: ["", "武器", "盾牌", "头部", "身体", "饰品"],
    weaponTypes: ["", "剑", "斧", "长枪", "弓", "法杖"],
    armorTypes: ["", "轻甲", "重甲", "法袍", "饰品"],
    elements: ["", "物理", "火", "冰", "雷", "水"],
    skillTypes: ["", "特技", "魔法"],
    switches: Array.from({ length: 33 }, (_, index) =>
      index === 0 ? "" : `开关 ${index}`,
    ),
    variables: Array.from({ length: 33 }, (_, index) =>
      index === 0 ? "" : `变量 ${index}`,
    ),
    terms: {
      basic: ["等级", "Lv", "HP", "MP", "TP", "EXP"],
      params: [
        "最大HP",
        "最大MP",
        "攻击",
        "防御",
        "魔攻",
        "魔防",
        "敏捷",
        "幸运",
      ],
      messages: {},
    },
  };

  const dataItems = dataList([
    {
      name: "回复药",
      description: "恢复 200 点 HP。",
      iconIndex: 176,
      itypeId: 1,
      price: 50,
      consumable: true,
    },
    {
      name: "魔力药",
      description: "恢复 60 点 MP。",
      iconIndex: 176,
      itypeId: 1,
      price: 120,
      consumable: true,
    },
    {
      name: "万能药",
      description: "解除所有异常状态。",
      iconIndex: 180,
      itypeId: 1,
      price: 200,
      consumable: true,
    },
    {
      name: "解毒草",
      description: "解除中毒状态。",
      iconIndex: 192,
      itypeId: 1,
      price: 30,
      consumable: true,
    },
    {
      name: "Boss 钥匙",
      description: "打开遗迹深处的大门。",
      iconIndex: 210,
      itypeId: 2,
      price: 0,
    },
    {
      name: "隐藏道具 A",
      description: "只在隐藏物品页出现的演示数据。",
      iconIndex: 194,
      itypeId: 3,
      price: 10,
    },
    {
      name: "隐藏道具 B",
      description: "用于验证类型筛选。",
      iconIndex: 195,
      itypeId: 4,
      price: 10,
    },
    {
      name: "古代金币",
      description: "可以卖给收藏家。",
      iconIndex: 205,
      itypeId: 1,
      price: 800,
    },
  ]);

  const dataWeapons = dataList([
    {
      name: "长剑",
      description: "常见的一手剑。",
      iconIndex: 96,
      wtypeId: 1,
      params: [0, 0, 18, 4, 0, 0, 0, 0],
      price: 300,
    },
    {
      name: "战斧",
      description: "威力大但速度慢。",
      iconIndex: 97,
      wtypeId: 2,
      params: [0, 0, 26, 2, 0, 0, -4, 0],
      price: 520,
    },
    {
      name: "长枪",
      description: "攻击范围更远。",
      iconIndex: 98,
      wtypeId: 3,
      params: [0, 0, 21, 6, 0, 0, -1, 0],
      price: 480,
    },
    {
      name: "短弓",
      description: "适合游侠。",
      iconIndex: 99,
      wtypeId: 4,
      params: [0, 0, 15, 3, 0, 0, 3, 0],
      price: 360,
    },
    {
      name: "橡木杖",
      description: "提升魔力。",
      iconIndex: 100,
      wtypeId: 5,
      params: [0, 0, 6, 2, 16, 6, 0, 0],
      price: 420,
    },
  ]);

  const dataArmors = dataList([
    {
      name: "圆盾",
      description: "轻便的盾牌。",
      iconIndex: 128,
      etypeId: 2,
      atypeId: 1,
      params: [0, 0, 0, 12, 0, 6, 0, 0],
      price: 240,
    },
    {
      name: "皮帽",
      description: "基础的头部防具。",
      iconIndex: 130,
      etypeId: 3,
      atypeId: 2,
      params: [0, 0, 0, 6, 0, 4, 0, 0],
      price: 160,
    },
    {
      name: "锁甲",
      description: "均衡的身体防具。",
      iconIndex: 132,
      etypeId: 4,
      atypeId: 3,
      params: [0, 0, 0, 18, 0, 10, -2, 0],
      price: 500,
    },
    {
      name: "法袍",
      description: "提升魔法防御。",
      iconIndex: 133,
      etypeId: 4,
      atypeId: 3,
      params: [0, 0, 0, 8, 6, 20, 0, 0],
      price: 460,
    },
    {
      name: "幸运戒指",
      description: "饰品槽装备。",
      iconIndex: 136,
      etypeId: 5,
      atypeId: 4,
      params: [0, 0, 0, 0, 0, 0, 4, 12],
      price: 900,
    },
  ]);

  const dataSkills = dataList([
    {
      name: "强击",
      description: "强力的物理攻击。",
      iconIndex: 76,
      stypeId: 1,
      mpCost: 6,
      tpCost: 0,
      scope: 1,
      occasion: 1,
      damage: { type: 1, formula: "a.atk * 2 - b.def" },
    },
    {
      name: "火球术",
      description: "对单体造成火属性伤害。",
      iconIndex: 64,
      stypeId: 2,
      mpCost: 12,
      tpCost: 0,
      scope: 1,
      occasion: 1,
      damage: { type: 3, elementId: 3, formula: "a.mat * 2 - b.mdf" },
    },
    {
      name: "冰锥",
      description: "对单体造成冰属性伤害。",
      iconIndex: 65,
      stypeId: 2,
      mpCost: 10,
      tpCost: 0,
      scope: 1,
      occasion: 1,
    },
    {
      name: "治疗术",
      description: "恢复单体 HP。",
      iconIndex: 72,
      stypeId: 2,
      mpCost: 14,
      tpCost: 0,
      scope: 7,
      occasion: 3,
    },
    {
      name: "群体治疗",
      description: "恢复全体 HP。",
      iconIndex: 73,
      stypeId: 2,
      mpCost: 30,
      tpCost: 0,
      scope: 8,
      occasion: 3,
    },
    {
      name: "疾风斩",
      description: "对全体敌人造成伤害。",
      iconIndex: 77,
      stypeId: 1,
      mpCost: 18,
      tpCost: 10,
      scope: 2,
      occasion: 1,
    },
    {
      name: "守护",
      description: "提升防御。",
      iconIndex: 78,
      stypeId: 1,
      mpCost: 8,
      tpCost: 0,
      scope: 11,
      occasion: 3,
    },
    {
      name: "复活",
      description: "复活一名队友。",
      iconIndex: 74,
      stypeId: 2,
      mpCost: 40,
      tpCost: 0,
      scope: 9,
      occasion: 3,
    },
  ]);

  const dataStates = dataList(
    STATE_NAMES.map((name, index) => ({
      name,
      iconIndex: 4 + index,
      restriction: index === 1 ? 4 : 0,
      priority: 50 - index * 5,
      removeAtBattleEnd: index > 1,
      autoRemovalTiming: index > 1 ? 1 : 0,
    })),
  );

  const dataClasses = dataList(
    CLASS_NAMES.map((name, index) => ({
      name,
      expParams: [30, 20, 30, 30],
      params: Array.from({ length: 8 }, (_, param) =>
        Array.from(
          { length: 99 },
          (_, level) => 60 + param * 8 + level * 3 + index * 2,
        ),
      ),
      learnings: [{ level: 1, skillId: index + 1, note: "" }],
      traits: [],
    })),
  );

  const dataActors = dataList(
    ACTOR_NAMES.map((name, index) => ({
      name,
      nickname: ["队长", "学者", "斥候", "治疗师"][index],
      profile: `${name} 是演示用角色，用于展示角色 / 队伍 / 装备编辑器。`,
      classId: index + 1,
      initialLevel: [8, 7, 6, 5][index],
      faceName: "Actor1",
      faceIndex: index,
      characterName: "Actor1",
      characterIndex: index,
      battlerName: "Actor1_1",
      equips: [
        index + 1,
        index < 2 ? 1 : 0,
        index < 2 ? 2 : 0,
        index === 0 ? 3 : 0,
        0,
      ],
      skills: [index + 1, ((index + 1) % dataSkills.length) + 1],
      states: index === 0 ? [1] : [],
    })),
  );

  const dataEnemies = dataList([
    {
      name: "史莱姆",
      battlerName: "Slime",
      exp: 12,
      gold: 8,
      params: [120, 10, 14, 8, 10, 8, 9, 10],
      actions: [{ skillId: 1, rating: 5 }],
    },
    {
      name: "哥布林",
      battlerName: "Goblin",
      exp: 24,
      gold: 18,
      params: [220, 20, 28, 16, 14, 12, 15, 12],
      actions: [{ skillId: 1, rating: 5 }],
    },
    {
      name: "遗迹守卫",
      battlerName: "Guard",
      exp: 80,
      gold: 120,
      params: [620, 40, 52, 46, 30, 28, 22, 16],
      actions: [{ skillId: 6, rating: 4 }],
    },
  ]);

  const dataTroops = dataList([
    {
      name: "史莱姆 ×2",
      members: [
        { enemyId: 1, x: 320, y: 240, hidden: false },
        { enemyId: 1, x: 420, y: 280, hidden: false },
      ],
      pages: [
        { conditions: {}, list: [{ code: 0, indent: 0, parameters: [] }] },
      ],
    },
    {
      name: "哥布林小队",
      members: [
        { enemyId: 2, x: 300, y: 260, hidden: false },
        { enemyId: 2, x: 440, y: 320, hidden: false },
        { enemyId: 3, x: 380, y: 200, hidden: true },
      ],
      pages: [
        { conditions: {}, list: [{ code: 0, indent: 0, parameters: [] }] },
      ],
    },
  ]);

  const dataCommonEvents = dataList([
    {
      name: "开场提示",
      trigger: 0,
      switchId: 1,
      list: [
        {
          code: 101,
          indent: 0,
          parameters: ["", 0, 0, 2, "欢迎来到预览地图。"],
        },
        {
          code: 401,
          indent: 0,
          parameters: ["这里只展示界面，不会执行游戏逻辑。"],
        },
        { code: 0, indent: 0, parameters: [] },
      ],
    },
    {
      name: "商店示例",
      trigger: 1,
      switchId: 0,
      list: [
        { code: 605, indent: 0, parameters: [] },
        { code: 0, indent: 0, parameters: [] },
      ],
    },
  ]);

  const dataTilesets = dataList([
    {
      name: "预览地图",
      mode: 1,
      tilesetNames: [],
      flags: new Array(8192).fill(0),
    },
  ]);

  const dataMapInfos = dataList([
    {
      name: "城镇广场",
      parentId: 0,
      order: 1,
      scrollX: 0,
      scrollY: 0,
      expanded: true,
    },
    {
      name: "地下遗迹",
      parentId: 0,
      order: 2,
      scrollX: 0,
      scrollY: 0,
      expanded: false,
    },
    {
      name: "秘密房间",
      parentId: 2,
      order: 1,
      scrollX: 0,
      scrollY: 0,
      expanded: false,
    },
  ]);

  const mapWidth = 20;
  const mapHeight = 15;
  const mapData = new Array(mapWidth * mapHeight).fill(0);
  for (let index = 0; index < mapData.length; index++) {
    mapData[index] =
      index % mapWidth === 0 || index % mapWidth === mapWidth - 1 ? 0 : 1;
  }

  /**
   * @param {number} id
   * @param {string} name
   * @param {number} x
   * @param {number} y
   * @param {Array<Record<string, any>>} list
   * @param {number} trigger
   */
  const makeMapEventData = (id, name, x, y, list, trigger = 0) => ({
    id,
    name,
    x,
    y,
    pages: [
      {
        conditions: { switch1Valid: false, variableValid: false },
        trigger,
        priorityType: 1,
        image: { characterName: "Actor1", characterIndex: id % 4, tileId: 0 },
        list,
      },
    ],
  });

  const mapEvents = {
    1: makeMapEventData(
      1,
      "村民",
      4,
      5,
      [
        {
          code: 101,
          indent: 0,
          parameters: ["Actor1", 0, 0, 2, "今天天气不错。"],
        },
        { code: 401, indent: 0, parameters: ["要来点回复药吗？"] },
        { code: 102, indent: 0, parameters: [["是", "否"], 0, 0, 2, 0] },
        { code: 402, indent: 0, parameters: [0, "是"] },
        { code: 0, indent: 0, parameters: [] },
      ],
      0,
    ),
    2: makeMapEventData(
      2,
      "宝箱",
      12,
      3,
      [
        { code: 125, indent: 0, parameters: [{ type: "item", id: 1 }] },
        { code: 0, indent: 0, parameters: [] },
      ],
      0,
    ),
    3: makeMapEventData(
      3,
      "巡逻的史莱姆",
      8,
      10,
      [
        { code: 301, indent: 0, parameters: [1, false, true] },
        { code: 601, indent: 0, parameters: [] },
        { code: 0, indent: 0, parameters: [] },
      ],
      2,
    ),
    4: makeMapEventData(
      4,
      "传送点",
      17,
      12,
      [
        { code: 201, indent: 0, parameters: [0, 2, 3, 0, 0] },
        { code: 0, indent: 0, parameters: [] },
      ],
      1,
    ),
    5: makeMapEventData(
      5,
      "告示牌",
      6,
      2,
      [
        { code: 401, indent: 0, parameters: ["这里是只读的示例事件。"] },
        { code: 0, indent: 0, parameters: [] },
      ],
      0,
    ),
  };

  const dataMap = {
    displayName: "城镇广场",
    width: mapWidth,
    height: mapHeight,
    tileWidth: 48,
    tileHeight: 48,
    tilesetId: 1,
    data: mapData,
    events: [null, ...Object.values(mapEvents)],
    note: "",
  };

  // ---------------------------------------------------------------- 运行时

  const game = {};

  game.$dataSystem = dataSystem;
  game.$dataItems = dataItems;
  game.$dataWeapons = dataWeapons;
  game.$dataArmors = dataArmors;
  game.$dataSkills = dataSkills;
  game.$dataStates = dataStates;
  game.$dataClasses = dataClasses;
  game.$dataActors = dataActors;
  game.$dataEnemies = dataEnemies;
  game.$dataTroops = dataTroops;
  game.$dataCommonEvents = dataCommonEvents;
  game.$dataTilesets = dataTilesets;
  game.$dataMapInfos = dataMapInfos;
  game.$dataMap = dataMap;
  game.$plugins = [{ name: "CheatPreviewMock", status: true, parameters: {} }];

  const actorIds = [1, 2, 3, 4];
  const actors = {};
  actorIds.forEach((id) => {
    actors[id] = new MockGameActor(game, id);
  });

  game.$gameActors = {
    _data: actors,
    actor(id) {
      return actors[id] || null;
    },
  };

  const partyItems = { 1: 12, 2: 6, 3: 2, 4: 20, 5: 1, 6: 0, 7: 0, 8: 3 };
  const weaponCounts = { 1: 1, 2: 1, 3: 0, 4: 1, 5: 1 };
  const armorCounts = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 };

  const party = {
    _actors: actorIds.slice(),
    _gold: 12450,
    _steps: 3721,
    _items: partyItems,
    _weapons: weaponCounts,
    _armors: armorCounts,
    maxBattleMembers() {
      return 4;
    },
    members() {
      return this._actors.map((id) => actors[id]).filter(Boolean);
    },
    allMembers() {
      return this.members();
    },
    battleMembers() {
      return this.members().slice(0, this.maxBattleMembers());
    },
    maxItems(item) {
      return item && item.itypeId === 2 ? 99 : 99;
    },
    numItems(item) {
      if (!item) {
        return 0;
      }

      if (item.wtypeId) {
        return weaponCounts[item.id] || 0;
      }

      if (item.etypeId) {
        return armorCounts[item.id] || 0;
      }

      return partyItems[item.id] || 0;
    },
    gainItem(item, amount) {
      if (!item) {
        return;
      }

      const count = Number(amount) || 0;

      if (item.wtypeId) {
        weaponCounts[item.id] = Math.max(
          0,
          (weaponCounts[item.id] || 0) + count,
        );
      } else if (item.etypeId) {
        armorCounts[item.id] = Math.max(0, (armorCounts[item.id] || 0) + count);
      } else {
        partyItems[item.id] = Math.max(0, (partyItems[item.id] || 0) + count);
      }
    },
    items() {
      return dataItems.filter((item) => item && this.numItems(item) > 0);
    },
    weapons() {
      return dataWeapons.filter((item) => item && this.numItems(item) > 0);
    },
    armors() {
      return dataArmors.filter((item) => item && this.numItems(item) > 0);
    },
    gold() {
      return this._gold;
    },
    gainGold(amount) {
      this._gold += Number(amount) || 0;
    },
    loseGold(amount) {
      this._gold = Math.max(0, this._gold - (Number(amount) || 0));
    },
    addActor(actorId) {
      if (!this._actors.includes(actorId) && actors[actorId]) {
        this._actors.push(actorId);
      }
    },
    removeActor(actorId) {
      this._actors = this._actors.filter((id) => id !== actorId);
    },
    swapOrder(left, right) {
      const list = this._actors;
      const a = Number(left);
      const b = Number(right);

      if (a < 0 || b < 0 || a >= list.length || b >= list.length) {
        return false;
      }

      [list[a], list[b]] = [list[b], list[a]];
      return true;
    },
  };
  game.$gameParty = party;

  const variableValues = Array.from({ length: 33 }, (_, index) => index * 10);
  const switchValues = Array.from(
    { length: 33 },
    (_, index) => index % 3 === 0,
  );

  game.$gameVariables = {
    _data: variableValues,
    value(id) {
      return variableValues[Number(id)] ?? 0;
    },
    setValue(id, value) {
      variableValues[Number(id)] = value;
    },
  };

  game.$gameSwitches = {
    _data: switchValues,
    value(id) {
      return !!switchValues[Number(id)];
    },
    setValue(id, value) {
      switchValues[Number(id)] = !!value;
    },
  };

  const selfSwitches = {};
  game.$gameSelfSwitches = {
    value(key) {
      return !!selfSwitches[Array.isArray(key) ? key.join(",") : String(key)];
    },
    setValue(key, value) {
      selfSwitches[Array.isArray(key) ? key.join(",") : String(key)] = !!value;
    },
  };

  const mapEventsList = Object.values(mapEvents).map((data) => ({
    _eventId: data.id,
    _x: data.x,
    _y: data.y,
    _realX: data.x * 48 + 24,
    _realY: data.y * 48 + 24,
    _direction: 2,
    _pageIndex: 0,
    _erased: false,
    eventId() {
      return data.id;
    },
    page() {
      return data.pages[0];
    },
    name() {
      return data.name;
    },
    characterName() {
      return data.pages[0].image.characterName;
    },
  }));

  game.$gameMap = {
    _events: mapEventsList,
    _interpreter: null,
    _displayName: dataMap.displayName,
    mapId() {
      return 1;
    },
    displayName() {
      return dataMap.displayName;
    },
    width() {
      return mapWidth;
    },
    height() {
      return mapHeight;
    },
    tileWidth() {
      return 48;
    },
    tileHeight() {
      return 48;
    },
    events() {
      return mapEventsList;
    },
    event(eventId) {
      return (
        mapEventsList.find((event) => event._eventId === Number(eventId)) ||
        null
      );
    },
    eventIdXy(x, y) {
      const found = mapEventsList.find(
        (event) => event._x === Number(x) && event._y === Number(y),
      );

      return found ? found._eventId : 0;
    },
    isValid(x, y) {
      return x >= 0 && y >= 0 && x < mapWidth && y < mapHeight;
    },
    isPassable(x, y) {
      if (x < 0 || y < 0 || x >= mapWidth || y >= mapHeight) {
        return false;
      }

      return mapData[y * mapWidth + x] !== 0;
    },
    canvasToMapX(x) {
      return Math.floor(x / 48);
    },
    canvasToMapY(y) {
      return Math.floor(y / 48);
    },
  };

  const player = {
    _x: 6,
    _y: 7,
    _realX: 6 * 48 + 24,
    _realY: 7 * 48 + 24,
    _direction: 2,
    _through: false,
    _moveSpeed: 4,
    _encounterCount: 0,
    _eventId: 0,
    get x() {
      return this._x;
    },
    get y() {
      return this._y;
    },
    direction() {
      return this._direction;
    },
    moveSpeed() {
      return this._moveSpeed;
    },
    setMoveSpeed(speed) {
      this._moveSpeed = Number(speed) || 4;
    },
    setPosition(x, y) {
      this._x = Number(x) || 0;
      this._y = Number(y) || 0;
    },
    center() {},
    canPass() {
      return true;
    },
    makeEncounterCount() {
      this._encounterCount = 0;
    },
    reserveTransfer() {},
    followers() {
      return {
        visibleFollowers() {
          return [makeFollower(5, 7, { id: 2, name: "米拉" })];
        },
        _data: [],
      };
    },
  };
  game.$gamePlayer = player;

  game.$gameSystem = {
    _saveCount: 7,
    _battleCount: 42,
    _winCount: 38,
    _escapeCount: 2,
    _savefileId: 1,
    _versionId: 9001,
    _framesOnSave: 7200,
    _switches: {},
    _variables: {},
    playtime() {
      return 8200;
    },
    playtimeText() {
      return "02:16:40";
    },
    saveCount() {
      return this._saveCount;
    },
    battleCount() {
      return this._battleCount;
    },
    winCount() {
      return this._winCount;
    },
    escapeCount() {
      return this._escapeCount;
    },
    isSaveEnabled() {
      return true;
    },
    enableSave() {},
    disableSave() {},
    onBeforeSave() {},
    onAfterLoad() {},
  };

  game.$gameTroop = {
    _enemies: [],
    _troopId: 0,
    _eventId: 0,
    members() {
      return [];
    },
    enemies() {
      return [];
    },
  };

  const pictures = {
    1: { _name: "Town", _x: 120, _y: 80, _origin: 0, _opacity: 255 },
    2: { _name: "Banner", _x: 360, _y: 160, _origin: 1, _opacity: 200 },
  };

  game.$gameScreen = {
    _pictures: [null, pictures[1], pictures[2]],
    _brightness: 200,
    _tone: [12, 0, 0, 0],
    _flashDuration: 12,
    _flashColor: [255, 0, 0, 120],
    _shakeDuration: 0,
    _shakePower: 0,
    _weatherType: "rain",
    _weatherPower: 2,
    picture(id) {
      return pictures[id] || null;
    },
    erasePicture(id) {
      delete pictures[id];
      this._pictures[id] = null;
    },
    clearPictures() {
      Object.keys(pictures).forEach((id) => this.erasePicture(Number(id)));
    },
    clearFade() {
      this._brightness = 255;
    },
    clearTone() {
      this._tone = [0, 0, 0, 0];
    },
    clearFlash() {
      this._flashDuration = 0;
      this._flashColor = [0, 0, 0, 0];
    },
    clearShake() {
      this._shakeDuration = 0;
      this._shakePower = 0;
    },
    clearWeather() {
      this._weatherType = "none";
      this._weatherPower = 0;
    },
  };

  game.$gameTimer = {
    _frames: 3725,
    _working: true,
    seconds() {
      return Math.floor(this._frames / 60);
    },
    isWorking() {
      return this._working;
    },
    set(seconds) {
      this._frames = Math.max(0, Math.floor(Number(seconds) || 0)) * 60;
    },
    start() {
      this._working = true;
    },
    stop() {
      this._working = false;
    },
  };

  game.$gameTemp = {
    reserveCommonEvent() {},
    clearCommonEvent() {},
    isCommonEventReserved() {
      return false;
    },
  };

  // ---------------------------------------------------------------- 引擎桩

  class MockSceneMap {}
  class MockSceneBattle {}

  game.Scene_Map = MockSceneMap;
  game.Scene_Battle = MockSceneBattle;

  game.Utils = {
    RPGMAKER_NAME: "MZ",
    RPGMAKER_VERSION: "1.8.0",
    isNwjs() {
      return false;
    },
    isOptionValid() {
      return false;
    },
    isTest() {
      return true;
    },
    isMobileDevice() {
      return false;
    },
  };

  game.SceneManager = {
    _scene: new MockSceneMap(),
    _nextScene: null,
    goto() {},
    push() {},
    pop() {},
    changeScene() {},
    updateScene() {},
    updateInputData() {},
  };

  game.BattleManager = {
    _phase: "start",
    _preemptive: false,
    _surprise: false,
    isBattleStart() {
      return false;
    },
    processVictory() {},
    processEscape() {},
    processDefeat() {},
    processAbort() {},
  };

  game.DataManager = {
    _maxSavefiles: 20,
    _lastAccessedId: 1,
    _globalId: "RMMZ",
    _globalInfo: [],
    isDatabaseLoaded() {
      return true;
    },
    maxSavefiles() {
      return 20;
    },
    savefileInfo() {
      return null;
    },
    loadSavefileInfo() {
      return null;
    },
    savefileExists() {
      return false;
    },
    makeSavename(id) {
      return `file${Number(id)}.rmmzsave`;
    },
    makeSaveName(id) {
      return `file${Number(id)}.rpgsave`;
    },
    setupNewGame() {},
    loadGame() {
      return false;
    },
    saveGame() {
      return false;
    },
    saveGlobalInfo() {},
    loadGlobalInfo() {
      return [];
    },
  };

  game.StorageManager = {
    saveToLocalFile() {},
    loadFromLocalFile() {
      return null;
    },
    localFileExists() {
      return false;
    },
    localFilePath() {
      return "";
    },
    filePath() {
      return "";
    },
    localFileDirectoryPath() {
      return "";
    },
    webStorageExists() {
      return false;
    },
  };

  game.ConfigManager = {
    alwaysDash: false,
    commandRemember: true,
    bgmVolume: 90,
    bgsVolume: 85,
    meVolume: 80,
    seVolume: 95,
    save() {
      return true;
    },
  };

  game.AudioManager = {
    _currentBgm: { name: "Town Theme", volume: 90, pitch: 100, pan: 0 },
    _currentBgs: { name: "Birds", volume: 60, pitch: 100, pan: 0 },
    _currentMe: null,
    stopBgm() {
      this._currentBgm = null;
    },
    stopBgs() {
      this._currentBgs = null;
    },
    stopMe() {
      this._currentMe = null;
    },
    stopSe() {},
    stopAll() {
      this._currentBgm = null;
      this._currentBgs = null;
      this._currentMe = null;
    },
  };

  game.ImageManager = createPlaceholderImageManager();

  game.Graphics = {
    width: 1280,
    height: 720,
    boxWidth: 816,
    boxHeight: 624,
    frameCount: 7200,
    pageToCanvasX(x) {
      return Number(x) - (this.width - this.boxWidth) / 2;
    },
    pageToCanvasY(y) {
      return Number(y) - (this.height - this.boxHeight) / 2;
    },
  };

  game.Input = {
    clear() {},
    _currentState: {},
    _latestButton: null,
  };

  game.TouchInput = {
    clear() {},
    _mousePressed: false,
  };

  game.$dataMapInfos = dataMapInfos;
  game.Game_Actor = MockGameActor;

  return game;
}

/**
 * 把演示运行时挂到目标对象（默认 window）。重复调用会覆盖为同一份新数据。
 *
 * @param {any} [target]
 * @returns {() => void} 清理函数
 */
export function installMockGame(
  target = typeof window !== "undefined" ? window : null,
) {
  if (!target) {
    return () => {};
  }

  const previous = new Map();
  const game = createMockGame();

  for (const [key, value] of Object.entries(game)) {
    previous.set(key, target[key]);
    target[key] = value;
  }

  return () => {
    for (const key of Object.keys(game)) {
      if (previous.get(key) === undefined) {
        delete target[key];
      } else {
        target[key] = previous.get(key);
      }
    }
  };
}
