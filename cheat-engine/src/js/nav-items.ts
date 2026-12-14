// 侧栏导航定义。面板元数据统一放在 panel-registry.ts；这里只把注册表
// 转换成界面使用的 NavItem（负责把 labelKey 按当前语言解析成 name）。
import {
  PANEL_NAV_TREE,
  getPanelDefinition,
  type PanelNavNode,
} from "./panel-registry.js";
import { t } from "./strings.js";

export interface NavItem {
  id?: string;
  name: string;
  icon: string;
  component?: string;
  children?: NavItem[];
}

function toNavItem(node: PanelNavNode): NavItem {
  if ("panel" in node) {
    const definition = getPanelDefinition(node.panel);

    if (!definition) {
      throw new Error(`[cheat plugin] 未注册的面板: ${node.panel}`);
    }

    return {
      name: t(definition.labelKey),
      icon: definition.icon,
      component: definition.key,
    };
  }

  return {
    id: node.id,
    name: t(node.labelKey),
    icon: node.icon,
    children: node.children.map((panel) => toNavItem({ panel })),
  };
}

export function buildNavTreeItems(): NavItem[] {
  return PANEL_NAV_TREE.map(toNavItem);
}
