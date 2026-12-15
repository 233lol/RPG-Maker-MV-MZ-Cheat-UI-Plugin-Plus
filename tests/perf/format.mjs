// 性能报告表格的终端排版辅助（按东亚宽字符宽度对齐）。

export function formatMs(value) {
  if (value >= 10) return `${value.toFixed(2)} ms`;
  if (value >= 1) return `${value.toFixed(3)} ms`;
  if (value >= 0.001) return `${value.toFixed(4)} ms`;
  return `${(value * 1000).toFixed(2)} µs`;
}

function charDisplayWidth(char) {
  const code = char.codePointAt(0);

  if (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  ) {
    return 2;
  }

  return 1;
}

export function displayWidth(text) {
  let width = 0;

  for (const char of text) {
    width += charDisplayWidth(char);
  }

  return width;
}

export function padDisplay(text, width, align = "left") {
  const padding = " ".repeat(Math.max(0, width - displayWidth(text)));

  return align === "right" ? `${padding}${text}` : `${text}${padding}`;
}

export function truncateDisplay(text, maxWidth) {
  if (displayWidth(text) <= maxWidth) {
    return text;
  }

  let result = "";
  let width = 0;

  for (const char of text) {
    const next = charDisplayWidth(char);

    if (width + next > maxWidth - 1) break;

    result += char;
    width += next;
  }

  return `${result}…`;
}
