// @ts-check
import { t } from "../js/strings.js";

const FACE_SIZE = 144;
const FACE_COLUMNS = 4;

/**
 * @param {number} index
 * @returns {{ sx: number, sy: number, sw: number, sh: number }}
 */
export function faceSourceRect(index) {
  const safe = Math.max(0, Math.trunc(Number(index) || 0));

  return {
    sx: (safe % FACE_COLUMNS) * FACE_SIZE,
    sy: Math.floor(safe / FACE_COLUMNS) * FACE_SIZE,
    sw: FACE_SIZE,
    sh: FACE_SIZE,
  };
}

/**
 * 等比缩放并居中到目标画布。
 *
 * @param {number} width
 * @param {number} height
 * @param {number} box
 * @returns {{ dx: number, dy: number, dw: number, dh: number }}
 */
export function containRect(width, height, box) {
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

export default {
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

  data() {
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

  template: `
<div class="message-portrait">
    <canvas
        v-show="ready"
        ref="canvas"
        :width="size"
        :height="size"
        role="img"
        :aria-label="label"></canvas>
    <div
        v-if="!ready"
        class="message-portrait__fallback d-flex align-center justify-center"
        :aria-label="label">
        <v-icon size="small">mdi-account</v-icon>
    </div>
</div>
    `,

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

      if (!canvas || typeof ImageManager === "undefined" || !ImageManager) {
        return;
      }

      /** @param {any} bitmap */
      const paint = (bitmap, source) => {
        if (this._request !== request || !bitmap || !bitmap.isReady()) {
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
        } catch (error) {
          return false;
        }
      };

      try {
        if (this.faceName) {
          const bitmap = ImageManager.loadFace(this.faceName);
          const source = faceSourceRect(this.faceIndex);

          if (paint(bitmap, source)) {
            this.ready = true;
          } else if (bitmap && typeof bitmap.addLoadListener === "function") {
            bitmap.addLoadListener(() => {
              if (paint(bitmap, source)) {
                this.ready = true;
              }
            });
          }
          return;
        }

        if (this.pictureName) {
          const bitmap = ImageManager.loadPicture(this.pictureName);

          if (paint(bitmap, null)) {
            this.ready = true;
          } else if (bitmap && typeof bitmap.addLoadListener === "function") {
            bitmap.addLoadListener(() => {
              if (paint(bitmap, null)) {
                this.ready = true;
              }
            });
          }
        }
      } catch (error) {
        this.ready = false;
      }
    },
  },
};
