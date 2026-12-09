// @ts-check
// 消息记录里的“说话人 -> 立绘图片”推断。
//
// 只把作者已经画出来的图片与说话人名字匹配，绝不根据当前显示状态猜测。
// 图片路径里的目录需要像 portrait / bust / face，避免把普通地图图片当成头像。

/**
 * @param {unknown} value
 * @returns {string}
 */
function normalized(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase()
    .replace(/[\s_-]+/g, " ");
}

/**
 * @param {any} game
 * @param {string} speaker
 * @returns {string}
 */
export function speakerPicture(game, speaker) {
  const screen = game.$gameScreen;

  if (!screen || !speaker || typeof screen.picture !== "function") {
    return "";
  }

  const matches = [];
  const limit = Math.min(200, screen.maxPictures ? screen.maxPictures() : 100);

  for (let id = 1; id <= limit; id++) {
    const pic = screen.picture(id);

    if (!pic || pic._actorPortraitId) {
      continue;
    }

    const name = String(
      typeof pic.name === "function" ? pic.name() : pic._name || "",
    );
    const opacity =
      typeof pic.opacity === "function" ? pic.opacity() : pic._opacity;

    if (!(Number(opacity) > 0 || Number(pic._targetOpacity) > 0)) {
      continue;
    }

    const parts = name.split("/");
    const directory = parts.slice(0, -1).join("/");

    if (
      parts.some((part) => normalized(part) === normalized(speaker)) &&
      /portrait|bust|face/i.test(directory)
    ) {
      matches.push(name);
    }
  }

  const distinct = Array.from(new Set(matches));
  return distinct.length === 1 ? distinct[0] : "";
}
