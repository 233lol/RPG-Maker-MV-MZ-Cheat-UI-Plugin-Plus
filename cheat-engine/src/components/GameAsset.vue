<template>
  <span
    class="game-asset"
    :style="{ '--game-asset-size': size + 'px' }"
    role="img"
    :aria-label="label || kind || 'Game artwork'"
  >
    <canvas
      ref="image"
      v-show="ready"
      :width="size"
      :height="size"
      aria-hidden="true"
    >
    </canvas>
    <v-icon
      v-if="!ready && visible"
      :size="Math.min(size, 24)"
      aria-hidden="true"
      >{{ placeholder }}</v-icon
    >
  </span>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { assetSourceRect, describeGameAsset } from "../js/assets/GameAsset.js";
import { loadOptionalAssetBitmap } from "../js/assets/OptionalBitmap.js";
import { getGameWindow } from "../js/message/MessageLogRuntime.js";

export function containRect(
  width: number,
  height: number,
  box: number,
): { dx: number; dy: number; dw: number; dh: number } {
  if (!width || !height || !box) {
    return { dx: 0, dy: 0, dw: box || 0, dh: box || 0 };
  }

  const scale = Math.min(box / width, box / height);
  const dw = width * scale;
  const dh = height * scale;

  return {
    dx: (box - dw) / 2,
    dy: (box - dh) / 2,
    dw,
    dh,
  };
}

function bitmapCanvas(bitmap: any): any {
  if (!bitmap) {
    return null;
  }

  return (
    bitmap.canvas || bitmap._canvas || bitmap._image || bitmap.__canvas || null
  );
}

export default defineComponent({
  name: "GameAsset",

  props: {
    kind: {
      type: String,
      default: "",
    },
    recordId: {
      type: Number,
      default: 0,
    },
    label: {
      type: String,
      default: "",
    },
    size: {
      type: Number,
      default: 32,
    },
    navigate: {
      type: Boolean,
      default: false,
    },
  },

  data() {
    return {
      ready: false,
      // 列表里可能有几百个 GameAsset（敌人 / 物品编辑器），滚动到可见时才
      // 解码图片，避免一次挂载几百张图 + 几百个占位 v-icon。
      visible: false,
      observer: null as any,
    };
  },

  computed: {
    descriptor(): any {
      return describeGameAsset(getGameWindow(), this.kind, this.recordId);
    },

    placeholder(): string {
      if (
        this.kind === "actor" ||
        this.kind === "actorSprite" ||
        this.kind === "battler"
      ) {
        return "mdi-account";
      }

      if (this.kind === "enemy") {
        return "mdi-skull";
      }

      if (this.kind === "skill") {
        return "mdi-lightning-bolt";
      }

      if (this.kind === "state") {
        return "mdi-flash";
      }

      return "mdi-image-outline";
    },
  },

  watch: {
    descriptor: {
      deep: true,
      handler() {
        if (this.visible) {
          this.draw();
        }
      },
    },
    size() {
      if (this.visible) {
        this.draw();
      }
    },
  },

  mounted() {
    const observe = (this as any).observeVisibility;

    if (typeof observe === "function") {
      observe.call(this);
    } else {
      (this as any).draw();
    }
  },

  beforeUnmount() {
    (this as any)._request = null;
    const disconnect = (this as any).disconnectObserver;

    if (typeof disconnect === "function") {
      disconnect.call(this);
    }
  },

  methods: {
    observeVisibility() {
      const element = this.$el as any;

      if (!element || typeof IntersectionObserver === "undefined") {
        this.reveal();
        return;
      }

      try {
        this.observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              this.reveal();
            }
          },
          { rootMargin: "200px 0px" },
        );
        this.observer.observe(element);
      } catch (error: any) {
        this.reveal();
      }
    },

    reveal() {
      if (this.visible) {
        return;
      }

      this.visible = true;
      this.disconnectObserver();
      this.draw();
    },

    disconnectObserver() {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
    },

    draw() {
      const request = {};
      (this as any)._request = request;
      this.ready = false;

      const canvas = this.$refs.image as any;
      const descriptor = this.descriptor;

      if (!canvas || !descriptor) {
        return;
      }

      const paint = (bitmap: any): boolean => {
        if ((this as any)._request !== request || !bitmap) {
          return false;
        }

        try {
          if (typeof bitmap.isReady === "function" && !bitmap.isReady()) {
            return false;
          }

          const source = bitmapCanvas(bitmap);

          if (!source) {
            return false;
          }

          const ctx = canvas.getContext("2d");

          if (!ctx) {
            return false;
          }

          const width = Number(source.width || source.naturalWidth || 0);
          const height = Number(source.height || source.naturalHeight || 0);
          const rect = assetSourceRect(descriptor, width, height);

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingEnabled =
            descriptor.type === "battler" || descriptor.type === "enemy";

          const target =
            descriptor.type === "battler" || descriptor.type === "enemy"
              ? containRect(rect.sw, rect.sh, canvas.width)
              : { dx: 0, dy: 0, dw: canvas.width, dh: canvas.height };

          ctx.drawImage(
            source,
            rect.sx,
            rect.sy,
            rect.sw,
            rect.sh,
            target.dx,
            target.dy,
            target.dw,
            target.dh,
          );
          this.ready = true;
          return true;
        } catch (error: any) {
          return false;
        }
      };

      try {
        const game = getGameWindow();

        return loadOptionalAssetBitmap(game, descriptor)
          .then((loaded) => {
            if (loaded && (this as any)._request === request) {
              paint(loaded);
            }
          })
          .catch(() => {
            // 可选素材失败时保留占位图标。
          });
      } catch (error: any) {
        this.ready = false;
      }
    },
  },
});
</script>
