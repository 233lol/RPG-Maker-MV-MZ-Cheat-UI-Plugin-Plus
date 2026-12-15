<template>
  <div
    v-if="card"
    class="tcg-card-layer"
    :class="{ 'is-closing': closing, 'is-pinned': pinned }"
    :style="[style, { '--tcg-card-height': cardHeight }]"
    role="dialog"
    aria-modal="false"
    :aria-label="ariaLabel"
    @mouseenter="keepOpen"
    @mouseleave="onPointerLeave"
    @focusout="onFocusOut"
  >
    <tcg-card
      ref="card"
      :card="card"
      :side="side"
      @flip="flipCard"
      @side="showSide"
      @close="closeCard"
    />
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";
import TcgCard from "./TcgCard.vue";
import { getGameWindow } from "../js/message/MessageLogRuntime.js";
import { readTcgCard } from "../js/tcg/TcgCardData.js";
import type { TcgKind } from "../js/tcg/TcgCardData.js";
import {
  cancelTcgCardClose,
  closeTcgCard,
  flipTcgCard,
  scheduleTcgCardClose,
  setTcgCardSide,
  subscribeTcgCard,
} from "../js/tcg/TcgCardController.js";
import type { TcgCardSide, TcgCardState } from "../js/tcg/TcgCardController.js";

const VIEWPORT_PADDING = 10;
const ANCHOR_GAP = 10;

interface TcgCardLayerData {
  card: any;
  side: TcgCardSide;
  pinned: boolean;
  closing: boolean;
  style: { left: string; top: string };
  _openedAt?: number;
  _focusBaseline?: number;
  _anchor?: Element | null;
  _listening?: boolean;
  _unsubscribe?: (() => void) | null;
  _positionTimer?: ReturnType<typeof setTimeout> | null;
  _onViewport?: (() => void) | null;
  _onKeyDown?: ((event: KeyboardEvent) => void) | null;
  _onPointerDown?: ((event: Event) => void) | null;
}

export default defineComponent({
  name: "TcgCardLayer",

  components: { TcgCard },

  data(): TcgCardLayerData {
    return {
      card: null as any,
      side: "front" as TcgCardSide,
      pinned: false,
      closing: false,
      style: { left: "0px", top: "0px" },
    };
  },

  computed: {
    cardHeight(): string {
      if (!this.card) {
        return "500px";
      }

      const details =
        (this.card.badges ? this.card.badges.length : 0) +
        (this.card.facts ? this.card.facts.length : 0);

      if (details >= 9) {
        return "500px";
      }

      return details >= 5 ? "476px" : "440px";
    },

    ariaLabel(): string {
      return `${t("tcg.open")}: ${this.card ? this.card.title : ""}`;
    },
  },

  created() {
    this._openedAt = 0;
    this._focusBaseline = 0;
    this._anchor = null;
    this._listening = false;
    this._unsubscribe = subscribeTcgCard(this.applyState);
  },

  beforeUnmount() {
    const unsubscribe = this._unsubscribe;

    if (unsubscribe) {
      unsubscribe();
    }

    if (this._positionTimer) {
      clearTimeout(this._positionTimer);
      this._positionTimer = null;
    }

    this.detachWindowListeners();
  },

  methods: {
    t,

    applyState(next: TcgCardState | null) {
      if (!next) {
        this.card = null;
        this._anchor = null;

        if (this._positionTimer) {
          clearTimeout(this._positionTimer);
        }

        this._positionTimer = null;
        this.detachWindowListeners();
        return;
      }

      const card = readTcgCard(
        getGameWindow(),
        next.kind as TcgKind,
        next.recordId,
      );

      if (!card) {
        closeTcgCard();
        return;
      }

      this.card = card;
      this.side = next.side;
      this.pinned = next.pinned;
      this.closing = next.closing;
      this._anchor = next.anchor;
      this.attachWindowListeners();

      this.$nextTick(() => {
        this.position();

        // 字体 / 美术 / 翻面动画会在一帧后改变高度，再夹一次，避免卡片
        // 有一半跑到屏幕外。
        if (this._positionTimer) {
          clearTimeout(this._positionTimer);
        }

        this._positionTimer = setTimeout(() => {
          this._positionTimer = null;
          this.position();
        }, 240);

        if (next.openedAt !== this._openedAt) {
          this._openedAt = next.openedAt;
          this._focusBaseline = next.focusToken;
        } else if (next.focusToken > this._focusBaseline) {
          this._focusBaseline = next.focusToken;
          this.focusCard();
        }
      });
    },

    attachWindowListeners() {
      if (this._listening) {
        return;
      }

      this._listening = true;
      this._onViewport = () => this.position();
      this._onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape" && event.key !== "Esc") {
          return;
        }

        event.stopPropagation();
        event.preventDefault();
        this.closeAndRestore();
      };
      this._onPointerDown = (event: Event) => {
        if (!this.$el) {
          return;
        }

        if (this.$el.contains(event.target as any)) {
          return;
        }

        const anchor = this._anchor;

        if (anchor && anchor.contains && anchor.contains(event.target)) {
          return;
        }

        this.closeAndRestore();
      };
      window.addEventListener("resize", this._onViewport);
      window.addEventListener("scroll", this._onViewport, true);
      window.addEventListener("keydown", this._onKeyDown, true);
      document.addEventListener("pointerdown", this._onPointerDown, true);
    },

    detachWindowListeners() {
      if (!this._listening) {
        return;
      }

      this._listening = false;
      window.removeEventListener("resize", this._onViewport);
      window.removeEventListener("scroll", this._onViewport, true);
      window.removeEventListener("keydown", this._onKeyDown, true);
      document.removeEventListener("pointerdown", this._onPointerDown, true);
    },

    position() {
      if (!this.card || !this.$el) {
        return;
      }

      const viewportWidth =
        window.innerWidth || document.documentElement.clientWidth;
      const viewportHeight =
        window.innerHeight || document.documentElement.clientHeight;
      const width = this.$el.offsetWidth || 360;
      const height = this.$el.offsetHeight || 470;
      const anchor = this._anchor;
      let rect: any = null;

      if (anchor && anchor.getBoundingClientRect) {
        rect = anchor.getBoundingClientRect();
      }

      if (!rect || (!rect.width && !rect.height)) {
        rect = {
          left: viewportWidth / 2,
          right: viewportWidth / 2,
          top: viewportHeight / 2,
          bottom: viewportHeight / 2,
          width: 0,
        };
      }

      let left: number;

      if (rect.right + ANCHOR_GAP + width <= viewportWidth - VIEWPORT_PADDING) {
        left = rect.right + ANCHOR_GAP;
      } else if (rect.left - ANCHOR_GAP - width >= VIEWPORT_PADDING) {
        left = rect.left - ANCHOR_GAP - width;
      } else {
        left = rect.left + rect.width / 2 - width / 2;
      }

      left = Math.max(
        VIEWPORT_PADDING,
        Math.min(left, viewportWidth - VIEWPORT_PADDING - width),
      );

      let top = rect.top - 6;

      if (top + height > viewportHeight - VIEWPORT_PADDING) {
        top = viewportHeight - VIEWPORT_PADDING - height;
      }

      if (top < VIEWPORT_PADDING) {
        top = VIEWPORT_PADDING;
      }

      // 预览页的缩放容器会让 fixed 定位相对它，而不是视口；用实际测量
      // 的差值校正回来。
      const current = this.$el.getBoundingClientRect();
      const appliedLeft = parseFloat(this.style.left) || 0;
      const appliedTop = parseFloat(this.style.top) || 0;
      const deltaLeft = current.left - appliedLeft;
      const deltaTop = current.top - appliedTop;

      this.style = {
        left: `${Math.round(left - deltaLeft)}px`,
        top: `${Math.round(top - deltaTop)}px`,
      };
    },

    focusCard() {
      const card = this.$refs.card as any;

      if (card && typeof card.focusCard === "function") {
        card.focusCard();
      }
    },

    restoreFocus() {
      const anchor = this._anchor;

      if (!anchor || typeof anchor.focus !== "function") {
        return;
      }

      const active = document.activeElement;

      if (active && this.$el && this.$el.contains(active)) {
        try {
          anchor.focus();
        } catch (error: any) {
          // 卡片打开期间锚点可能已被移除
        }
      }
    },

    closeAndRestore() {
      const active = document.activeElement;
      const hadFocus = !!(active && this.$el && this.$el.contains(active));

      closeTcgCard();

      if (hadFocus) {
        this.restoreFocus();
      }
    },

    keepOpen() {
      cancelTcgCardClose();
    },

    onPointerLeave() {
      if (!this.pinned) {
        scheduleTcgCardClose(180);
      }
    },

    onFocusOut(event: FocusEvent) {
      if (!this.pinned) {
        return;
      }

      const related = event && (event.relatedTarget as any);

      if (related && this.$el && this.$el.contains(related)) {
        return;
      }

      scheduleTcgCardClose(120);
    },

    flipCard() {
      flipTcgCard();
      this.position();
    },

    showSide(side: TcgCardSide) {
      setTcgCardSide(side);
      this.$nextTick(() => this.position());
    },

    closeCard() {
      this.closeAndRestore();
    },
  },

  watch: {
    side() {
      this.$nextTick(() => this.position());
    },
  },
});
</script>
