// @ts-check
// 把 “[icon 12]” 标记拆成文本段与图标段，供消息记录渲染。

/**
 * @typedef {{ text?: string, icon?: number }} MessageTextPart
 */

/**
 * @param {unknown} value
 * @returns {MessageTextPart[]}
 */
export function parseMessageTextParts(value) {
  const source = String(value || "");
  /** @type {MessageTextPart[]} */
  const parts = [];
  const pattern = /\[icon (\d+)\]/g;
  let last = 0;
  let match;

  while ((match = pattern.exec(source))) {
    if (match.index > last) {
      parts.push({ text: source.slice(last, match.index) });
    }

    parts.push({ icon: Number(match[1]) });
    last = pattern.lastIndex;
  }

  if (last < source.length) {
    parts.push({ text: source.slice(last) });
  }

  return parts;
}
