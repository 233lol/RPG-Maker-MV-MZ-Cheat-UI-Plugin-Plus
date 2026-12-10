// 把 “[icon 12]” 标记拆成文本段与图标段，供消息记录渲染。

export type MessageTextPart = { text?: string; icon?: number };

export function parseMessageTextParts(value: unknown): MessageTextPart[] {
  const source = String(value || "");
  const parts: MessageTextPart[] = [];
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
