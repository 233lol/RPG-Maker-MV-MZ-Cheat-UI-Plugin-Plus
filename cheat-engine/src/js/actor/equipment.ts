// 角色装备槽 / 可选装备的纯逻辑，方便脱离 Vue 与游戏运行时做单测。

function toLabel(value: number, fallback: string): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

/**
 * 槽位对应的装备类型 ID（1 = 武器，2/3/... = 盾 / 头 / 身体 / 饰品）。
 */
export function getEquipTypeId(actor: any, slotId: number): number {
  try {
    if (actor && typeof actor.equipSlots === "function") {
      return Number(actor.equipSlots()[slotId]) || 0;
    }
  } catch (error: any) {
    // 装备槽数据损坏时按未知槽处理
  }

  return 0;
}

/**
 * 装备槽名称。RPG Maker 的 equipSlots 存的是 equipTypeId，
 * `$dataSystem.equipTypes` 才是给玩家看的名字。
 */
export function getEquipSlotName(
  system: any,
  actor: any,
  slotId: number,
): string {
  const equipTypes =
    system && Array.isArray(system.equipTypes) ? system.equipTypes : [];
  const typeId = getEquipTypeId(actor, slotId);

  return toLabel(equipTypes[typeId] ?? equipTypes[slotId + 1], "");
}

/**
 * 可选装备。0 号槽是武器，其余槽按防具处理；是否真的能装备交给
 * 引擎自己的 actor.canEquip() 判断，兼容插件改过的装备规则。
 */
export function getEquipOptions(
  actor: any,
  slotId: number,
  weapons: any,
  armors: any,
): Array<{ title: string; value: number }> {
  const slotTypeId = getEquipTypeId(actor, slotId);
  const isWeaponSlot = slotTypeId === 1 || (slotTypeId === 0 && slotId === 0);
  const source = isWeaponSlot ? weapons : armors;
  const list = Array.isArray(source) ? source : [];
  const canEquip: (item: any) => any =
    actor && typeof actor.canEquip === "function"
      ? (item) => actor.canEquip(item)
      : () => true;

  return list
    .filter((item) => item && Number(item.id) > 0)
    .filter((item) => {
      // canEquip 只判断「职业能否装备这个类型」，不区分具体槽位。
      // 例如身体防具在盾槽也会返回 true，必须再按槽位类型过滤。
      if (!isWeaponSlot && slotTypeId > 0) {
        if (Number(item.etypeId) !== slotTypeId) {
          return false;
        }
      }

      try {
        return canEquip(item);
      } catch (error: any) {
        return true;
      }
    })
    .map((item) => ({
      title: toLabel(item.name, `#${item.id}`),
      value: Number(item.id),
    }));
}

/**
 * 按槽位取装备对象。id 为 0 / 空时返回 null（表示卸下）。
 */
export function getEquipItem(
  slotId: number,
  id: number,
  weapons: any,
  armors: any,
  slotTypeId?: number,
): any {
  const numericId = Number(id) || 0;
  if (numericId <= 0) {
    return null;
  }

  const typeId = Number(slotTypeId) || (slotId === 0 ? 1 : 0);
  const source = typeId === 1 ? weapons : armors;
  return source && source[numericId] ? source[numericId] : null;
}

/**
 * 生成界面用的装备行：槽位名、当前装备、可选列表。
 */
export function getEquipmentRows(
  actor: any,
  system: any,
  weapons: any,
  armors: any,
): Array<{
  slotId: number;
  slotTypeId: number;
  slotName: string;
  equipId: number;
  options: Array<{ title: string; value: number }>;
}> {
  let equips: any[] = [];
  try {
    if (actor && typeof actor.equips === "function") {
      equips = actor.equips() || [];
    }
  } catch (error: any) {
    equips = [];
  }

  if (!Array.isArray(equips)) {
    return [];
  }

  return equips.map((equip, slotId) => {
    const options = getEquipOptions(actor, slotId, weapons, armors);
    const equipId = equip ? Number(equip.id) || 0 : 0;

    // 当前装备可能因为职业/插件规则变化已经不在 canEquip 列表里，
    // 仍然要显示出来，否则下拉框会看似「空装备」。
    if (equipId > 0 && !options.some((option) => option.value === equipId)) {
      options.unshift({
        title: toLabel(equip.name, `#${equipId}`),
        value: equipId,
      });
    }

    return {
      slotId,
      slotTypeId: getEquipTypeId(actor, slotId),
      slotName: getEquipSlotName(system, actor, slotId),
      equipId,
      options,
    };
  });
}
