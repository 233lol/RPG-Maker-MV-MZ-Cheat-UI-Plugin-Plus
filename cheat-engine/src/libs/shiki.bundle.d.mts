// 运行时按需动态 import 的 Shiki 预构建包（见 tools/build-shiki.mjs）。
// 只声明 GeneralPanel 实际用到的 codeToHtml。
export function codeToHtml(
  code: string,
  options?: Record<string, unknown>,
): string | Promise<string>;
