// 独立作弊窗口 / 地图窗口共用的窗口句柄与 NW.js 能力判断。

export function isWindowAlive(win: any): boolean {
  try {
    return !!win && !win.closed;
  } catch (error: any) {
    return false;
  }
}

export function isPopoutWindowSupported(): boolean {
  try {
    return (
      typeof nw === "object" &&
      !!nw &&
      !!nw.Window &&
      typeof nw.Window.open === "function"
    );
  } catch (error: any) {
    return false;
  }
}

export function buildCheatPageUrl(page: string): string {
  const base = String(window.location.href || "").split(/[?#]/)[0];

  return new URL(`cheat/${page}`, base).href;
}
