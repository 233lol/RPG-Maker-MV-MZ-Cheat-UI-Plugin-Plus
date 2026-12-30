<template>
  <canvas
    ref="canvas"
    class="message-icon"
    :width="size"
    :height="size"
    aria-hidden="true"
  >
  </canvas>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";

// 从游戏自带的 system/IconSet.png 里画一个图标。
// 与消息窗口使用的图标编号一致；图片缺失时保持透明，不画假的图标。

const ICON_SIZE = 32;
const ICONS_PER_ROW = 16;

export function iconSourceRect(
  index: number,
  iconSize: number = ICON_SIZE,
): {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
} {
  const safe = Math.max(0, Math.trunc(Number(index) || 0));
  const size = Math.max(1, Math.trunc(Number(iconSize) || ICON_SIZE));

  return {
    sx: (safe % ICONS_PER_ROW) * size,
    sy: Math.floor(safe / ICONS_PER_ROW) * size,
    sw: size,
    sh: size,
  };
}

interface MessageIconData {
  _request?: object | null;
}

export default defineComponent({
  name: "MessageIcon",

  data(): MessageIconData {
    return {};
  },

  props: {
    index: {
      type: Number,
      default: 0,
    },
    size: {
      type: Number,
      default: 22,
    },
  },

  watch: {
    index() {
      this.draw();
    },
    size() {
      this.draw();
    },
  },

  mounted() {
    this.draw();
  },

  beforeUnmount() {
    this._request = null;
  },

  methods: {
    draw() {
      const request = {};
      this._request = request;
      const canvas = this.$refs.canvas;

      if (!canvas || typeof ImageManager === "undefined" || !ImageManager) {
        return;
      }

      const paint = (bitmap: any) => {
        if (this._request !== request || !bitmap || !bitmap.isReady()) {
          return false;
        }

        try {
          const ctx = canvas.getContext("2d");

          if (!ctx) {
            return false;
          }

          const source = bitmap.canvas || bitmap._canvas || bitmap._image;
          const imageWidth = Number(source && source.width) || 0;
          const iconSize =
            imageWidth > 0 && imageWidth % ICONS_PER_ROW === 0
              ? imageWidth / ICONS_PER_ROW
              : ICON_SIZE;
          const rect = iconSourceRect(this.index, iconSize);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(
            source,
            rect.sx,
            rect.sy,
            rect.sw,
            rect.sh,
            0,
            0,
            canvas.width,
            canvas.height,
          );
          return true;
        } catch (error: any) {
          return false;
        }
      };

      try {
        const bitmap = ImageManager.loadSystem("IconSet");

        if (
          !paint(bitmap) &&
          bitmap &&
          typeof bitmap.addLoadListener === "function"
        ) {
          bitmap.addLoadListener(() => paint(bitmap));
        }
      } catch (error: any) {
        // 没有 IconSet 时静默跳过
      }
    },
  },
});
</script>
