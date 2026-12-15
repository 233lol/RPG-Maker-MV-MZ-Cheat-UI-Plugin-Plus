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

// 列表里可能有几百上千个 GameAsset；给每个实例单独 new IntersectionObserver
// 会在面板挂载时创建同样多的 observer。这里共用一个 observer 和元素回调表，
// 元素进入视口后立即注销，组件卸载时也只摘掉自己的元素。
let sharedVisibilityObserver: any = null;
let sharedVisibilityObserverCtor: any = null;
const visibilityCallbacks = new Map<Element, () => void>();

function getSharedVisibilityObserver(): any {
  if (typeof IntersectionObserver === "undefined") {
    sharedVisibilityObserver = null;
    sharedVisibilityObserverCtor = null;
    visibilityCallbacks.clear();
    return null;
  }

  if (
    sharedVisibilityObserver &&
    sharedVisibilityObserverCtor === IntersectionObserver
  ) {
    return sharedVisibilityObserver;
  }

  sharedVisibilityObserver = null;
  sharedVisibilityObserverCtor = null;
  visibilityCallbacks.clear();

  try {
    sharedVisibilityObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }

          const callback = visibilityCallbacks.get(entry.target);

          if (callback) {
            callback();
          }
        }
      },
      { rootMargin: "200px 0px" },
    );
    sharedVisibilityObserverCtor = IntersectionObserver;
  } catch (error: any) {
    sharedVisibilityObserver = null;
    sharedVisibilityObserverCtor = null;
  }

  return sharedVisibilityObserver;
}

function observeSharedVisibility(
  element: Element,
  callback: () => void,
): boolean {
  const observer = getSharedVisibilityObserver();

  if (!observer) {
    return false;
  }

  try {
    visibilityCallbacks.set(element, callback);
    observer.observe(element);
    return true;
  } catch (error: any) {
    visibilityCallbacks.delete(element);
    return false;
  }
}

function unobserveSharedVisibility(element: Element | null): void {
  if (!element) {
    return;
  }

  visibilityCallbacks.delete(element);

  if (sharedVisibilityObserver) {
    try {
      if (typeof sharedVisibilityObserver.unobserve === "function") {
        sharedVisibilityObserver.unobserve(element);
      } else if (typeof sharedVisibilityObserver.disconnect === "function") {
        sharedVisibilityObserver.disconnect();
      }
    } catch (error: any) {
      // 忽略 observer 已失效的情况
    }
  }
}

interface GameAssetData {
  ready: boolean;
  visible: boolean;
  observer: any;
  _request?: object | null;
  __observerElement?: Element | null;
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

  data(): GameAssetData {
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
    // descriptor 由 kind / recordId 和游戏静态数据算出，不需要 deep watch
    // 每次变化都递归遍历整个描述对象。
    descriptor: {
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
    const observe = this.observeVisibility;

    if (typeof observe === "function") {
      observe.call(this);
    } else {
      this.draw();
    }
  },

  beforeUnmount() {
    this._request = null;
    const disconnect = this.disconnectObserver;

    if (typeof disconnect === "function") {
      disconnect.call(this);
    }
  },

  methods: {
    observeVisibility() {
      const element = this.$el as any;

      if (!element) {
        this.reveal();
        return;
      }

      const observer = getSharedVisibilityObserver();

      if (!observer) {
        this.reveal();
        return;
      }

      // 兼容调试 / 单测直接触发 observer.callback；真正的共享 observer
      // 由模块级表统一派发，这里不再为每个实例构造 IntersectionObserver。
      this.observer = {
        callback: (entries: any[]) => {
          if (entries.some((entry: any) => entry && entry.isIntersecting)) {
            this.reveal();
          }
        },
      };
      this.__observerElement = element;

      if (
        !observeSharedVisibility(element, () => {
          this.reveal();
        })
      ) {
        this.__observerElement = null;
        this.observer = null;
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
      const element = this.__observerElement || null;
      this.__observerElement = null;
      unobserveSharedVisibility(element);
      this.observer = null;
    },

    draw() {
      const request = {};
      this._request = request;
      this.ready = false;

      const canvas = this.$refs.image as any;
      const descriptor = this.descriptor;

      if (!canvas || !descriptor) {
        return;
      }

      const paint = (bitmap: any): boolean => {
        if (this._request !== request || !bitmap) {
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
            if (loaded && this._request === request) {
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
