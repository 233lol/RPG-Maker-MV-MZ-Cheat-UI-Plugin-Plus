<template>
  <div class="message-portrait">
    <canvas
      v-show="ready"
      ref="canvas"
      :width="size"
      :height="size"
      role="img"
      :aria-label="label"
    ></canvas>
    <div
      v-if="!ready"
      class="message-portrait__fallback d-flex align-center justify-center"
      :aria-label="label"
    >
      <v-icon size="small">mdi-account</v-icon>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { loadOptionalAssetBitmap } from "../js/assets/OptionalBitmap.js";
import { getGameWindow } from "../js/message/MessageLogRuntime.js";
import { t } from "../js/strings.js";

const FACE_SIZE = 144;
const FACE_COLUMNS = 4;

export function faceSourceRect(
  index: number,
  sheetWidth: number = FACE_SIZE * FACE_COLUMNS,
  sheetHeight: number = FACE_SIZE * 2,
): {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
} {
  const safe = Math.max(0, Math.trunc(Number(index) || 0));
  const width = Math.max(0, Math.trunc(Number(sheetWidth) || 0));
  const height = Math.max(0, Math.trunc(Number(sheetHeight) || 0));

  // 标准脸图是 4x2、每格 144px；KC 等插件的合成脸图尺寸可能不同，
  // 仍然按 4x2 网格切分，避免把整张合成图当成单张头像显示。
  if (width > 0 && height > 0 && Math.abs(width / height - 2) < 0.05) {
    const cellWidth = width / FACE_COLUMNS;
    const cellHeight = height / 2;

    return {
      sx: (safe % FACE_COLUMNS) * cellWidth,
      sy: Math.floor(safe / FACE_COLUMNS) * cellHeight,
      sw: cellWidth,
      sh: cellHeight,
    };
  }

  // 非 4x2 的自定义立绘 / 单张脸图：整张图作为一个头像。
  if (width > 0 && height > 0) {
    return { sx: 0, sy: 0, sw: width, sh: height };
  }

  return {
    sx: (safe % FACE_COLUMNS) * FACE_SIZE,
    sy: Math.floor(safe / FACE_COLUMNS) * FACE_SIZE,
    sw: FACE_SIZE,
    sh: FACE_SIZE,
  };
}

/**
 * 等比缩放并居中到目标画布。
 */
export function containRect(
  width: number,
  height: number,
  box: number,
): { dx: number; dy: number; dw: number; dh: number } {
  const w = Math.max(0, Number(width) || 0);
  const h = Math.max(0, Number(height) || 0);

  if (!w || !h) {
    return { dx: 0, dy: 0, dw: box, dh: box };
  }

  const scale = Math.min(box / w, box / h);
  const dw = w * scale;
  const dh = h * scale;

  return {
    dx: (box - dw) / 2,
    dy: (box - dh) / 2,
    dw,
    dh,
  };
}

export default defineComponent({
  name: "MessagePortrait",

  props: {
    faceName: {
      type: String,
      default: "",
    },
    faceIndex: {
      type: Number,
      default: 0,
    },
    speaker: {
      type: String,
      default: "",
    },
    pictureName: {
      type: String,
      default: "",
    },
  },

  data(): { ready: boolean; size: number; _request?: object | null } {
    return {
      ready: false,
      size: 56,
    };
  },

  computed: {
    label() {
      return this.speaker
        ? t("messageLog.portraitAlt", { name: this.speaker })
        : t("messageLog.portraitUnavailable");
    },
  },

  watch: {
    faceName() {
      this.draw();
    },
    faceIndex() {
      this.draw();
    },
    pictureName() {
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
      this.ready = false;

      const canvas = this.$refs.canvas;

      if (!canvas) {
        return;
      }

      const paint = (bitmap: any, source: any) => {
        if (this._request !== request || !bitmap) {
          return false;
        }

        if (typeof bitmap.isReady === "function" && !bitmap.isReady()) {
          return false;
        }

        try {
          const ctx = canvas.getContext("2d");

          if (!ctx) {
            return false;
          }

          const image = bitmap.canvas || bitmap._canvas || bitmap._image;
          const width = Number(bitmap.width) || 0;
          const height = Number(bitmap.height) || 0;

          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (source) {
            ctx.drawImage(
              image,
              source.sx,
              source.sy,
              source.sw,
              source.sh,
              0,
              0,
              canvas.width,
              canvas.height,
            );
          } else {
            const rect = containRect(width, height, canvas.width);
            ctx.drawImage(
              image,
              0,
              0,
              width,
              height,
              rect.dx,
              rect.dy,
              rect.dw,
              rect.dh,
            );
          }

          return true;
        } catch (error: any) {
          return false;
        }
      };

      try {
        const game = getGameWindow();

        if (!game) {
          return;
        }

        if (this.faceName) {
          const index = this.faceIndex;

          return loadOptionalAssetBitmap(game, {
            type: "face",
            name: this.faceName,
            index,
          })
            .then((bitmap) => {
              if (!bitmap || this._request !== request) {
                return;
              }

              const source = faceSourceRect(
                index,
                Number(bitmap.width) || FACE_SIZE * FACE_COLUMNS,
                Number(bitmap.height) || FACE_SIZE * 2,
              );

              if (paint(bitmap, source)) {
                this.ready = true;
              }
            })
            .catch(() => {
              this.ready = false;
            });
        }

        if (this.pictureName) {
          return loadOptionalAssetBitmap(game, {
            type: "picture",
            name: this.pictureName,
          })
            .then((bitmap) => {
              if (bitmap && paint(bitmap, null)) {
                this.ready = true;
              }
            })
            .catch(() => {
              this.ready = false;
            });
        }
      } catch (error: any) {
        this.ready = false;
      }
    },
  },
});
</script>
