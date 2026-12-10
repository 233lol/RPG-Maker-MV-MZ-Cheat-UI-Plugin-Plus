// 角色状态（状态异常 / Buff 状态）的纯逻辑。

function toStateRow(
  state: any,
  id: number,
  dataStates: any,
): { id: number; name: string; iconIndex: number } {
  const data = dataStates && dataStates[id] ? dataStates[id] : null;
  const name = state?.name ?? data?.name ?? `#${id}`;

  return {
    id,
    name: String(name),
    iconIndex: Number(state?.iconIndex ?? data?.iconIndex ?? 0) || 0,
  };
}

/**
 * 当前生效的状态列表。
 */
export function getActiveStates(
  actor: any,
  dataStates: any,
): Array<{ id: number; name: string; iconIndex: number }> {
  let states: any[] = [];

  try {
    if (actor && typeof actor.states === "function") {
      states = actor.states() || [];
    }
  } catch (error: any) {
    states = [];
  }

  if (!Array.isArray(states)) {
    return [];
  }

  const rows: any[] = [];
  for (const state of states) {
    const id = Number(state?.id) || 0;
    if (id > 0) {
      rows.push(toStateRow(state, id, dataStates));
    }
  }

  return rows;
}

/**
 * 还没生效、可以添加的状态。
 */
export function getAvailableStates(
  actor: any,
  dataStates: any,
): Array<{ title: string; value: number }> {
  const list = Array.isArray(dataStates) ? dataStates : [];
  const isAffected: (id: any) => any =
    actor && typeof actor.isStateAffected === "function"
      ? (id) => {
          try {
            return actor.isStateAffected(id);
          } catch (error: any) {
            return false;
          }
        }
      : () => false;

  return list
    .filter((state) => state && Number(state.id) > 0)
    .filter((state) => !isAffected(Number(state.id)))
    .map((state) => ({
      title: String(state.name || `#${state.id}`),
      value: Number(state.id),
    }));
}
