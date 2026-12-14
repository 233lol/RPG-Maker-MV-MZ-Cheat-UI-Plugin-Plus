import { CommandParser } from "./CommandParser.js";
import { getCommandIcon, getCommandLabel } from "./EventAnalyzerCommands.js";

/**
 * 把一段事件指令解析并压平成「缩进行」，供地图事件浏览器的内容预览使用。
 * 与事件分析器共用 CommandParser 和指令名称表，避免两处解析结果不一致。
 */

export interface CommandTreeRow {
  id: number;
  depth: number;
  icon: string;
  label: string;
  commandIndex?: number;
  node?: any;
}

export interface CommandLookup {
  getCommonEvent?: (id: number) => any;
  getBattleTroop?: (id: number) => any;
}

export function buildCommandTreeRows(
  list: any[],
  db: CommandLookup | null,
  dataSystem: any | null,
): CommandTreeRow[] {
  const parsed = new CommandParser(list, db, dataSystem).parse();

  return flattenCommandNodes(parsed);
}

export function flattenCommandNodes(
  nodes: any[],
  depth = 0,
  nextId = { value: 1 },
): CommandTreeRow[] {
  const rows: CommandTreeRow[] = [];

  const row = (
    icon: string,
    label: string,
    node: any,
    level = depth,
  ): CommandTreeRow => ({
    id: nextId.value++,
    depth: level,
    icon,
    label,
    commandIndex: node ? node.commandIndex : undefined,
    node,
  });

  // 子树可能有十万级行，不能用 rows.push(...child) 展开参数，
  // 否则会抛「Maximum call stack size exceeded」。
  const append = (child: CommandTreeRow[]) => {
    for (const childRow of child) {
      rows.push(childRow);
    }
  };

  for (const node of nodes || []) {
    if (!node) {
      continue;
    }

    if (node.kind === "command") {
      rows.push(
        row(
          getCommandIcon(node.code),
          node.label || getCommandLabel(node.code),
          node,
        ),
      );
    } else if (node.kind === "branch") {
      rows.push(row("mdi-source-branch", "IF: " + node.condition, node));
      append(flattenCommandNodes(node.trueNodes, depth + 1, nextId));

      if (node.falseNodes && node.falseNodes.length) {
        rows.push(row("mdi-source-branch", "ELSE", node));
        append(flattenCommandNodes(node.falseNodes, depth + 1, nextId));
      }
    } else if (node.kind === "loop") {
      rows.push(row("mdi-repeat", "LOOP", node));
      append(flattenCommandNodes(node.bodyNodes, depth + 1, nextId));
    } else if (node.kind === "choices") {
      rows.push(
        row(
          "mdi-format-list-bulleted",
          "CHOICES: " + (node.choiceTexts || []).join(" / "),
          node,
        ),
      );

      for (const branch of node.branches || []) {
        rows.push(
          row("mdi-menu-right", "WHEN: " + branch.label, node, depth + 1),
        );
        append(flattenCommandNodes(branch.nodes, depth + 2, nextId));
      }
    } else if (node.kind === "battle" || node.kind === "battle-ref") {
      rows.push(row("mdi-sword-cross", node.label || "BATTLE", node));

      for (const section of node.sections || []) {
        rows.push(row("mdi-chevron-right", section.label, node, depth + 1));
        append(flattenCommandNodes(section.nodes, depth + 2, nextId));
      }
    } else if (node.kind === "event-ref" || node.kind === "cycle-ref") {
      rows.push(
        row(
          node.kind === "cycle-ref" ? "mdi-sync-alert" : "mdi-link-variant",
          node.label || "Common Event",
          node,
        ),
      );
      append(flattenCommandNodes(node.nodes, depth + 1, nextId));
    }
  }

  return rows;
}
