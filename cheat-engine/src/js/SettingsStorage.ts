// 按设置文件路径复用 KeyValueStorage 实例。
//
// Appearance / HoldSpeedBoost / MouseControls / PanelState 等模块都需要
// 「第一次使用时创建，之后复用」；集中在这里避免每个模块各写一份缓存变量。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";

const stores = new Map<string, KeyValueStorage>();

export function getSettingsStorage(fileName: string): KeyValueStorage {
  const filePath = getCheatSettingsPath(fileName);
  let storage = stores.get(filePath);

  if (!storage) {
    storage = new KeyValueStorage(filePath);
    stores.set(filePath, storage);
  }

  return storage;
}
