// 判断事件目标 / 焦点是否位于可编辑输入控件内。
export const EDITABLE_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [contenteditable='plaintext-only']";

export function isEditableTarget(target: any): boolean {
  if (!target || typeof target.closest !== "function") {
    return false;
  }

  try {
    return !!target.closest(EDITABLE_SELECTOR);
  } catch (error: any) {
    return false;
  }
}
