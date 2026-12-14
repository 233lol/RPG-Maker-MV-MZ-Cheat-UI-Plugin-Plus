<template>
  <span
    ref="anchor"
    class="database-detail-label tcg-card-anchor"
    tabindex="0"
    aria-haspopup="dialog"
    :aria-label="ariaLabel"
    @mouseenter="scheduleOpen"
    @mouseleave="onPointerLeave"
    @focus="onFocus"
    @blur="onBlur"
    @click.stop="openPinned"
    @keydown.enter.stop.prevent="openPinned"
    @keydown.space.stop.prevent="openPinned"
    @keydown.esc.stop.prevent="closeNow"
  >
    <game-asset
      v-if="showAsset && kind !== 'class'"
      :kind="kind"
      :record-id="recordId"
      :label="label"
      :size="20"
    >
    </game-asset>
    <slot>{{ label }}</slot>
  </span>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";
import GameAsset from "./GameAsset.vue";
import {
  cancelTcgCardClose,
  closeTcgCard,
  focusTcgCard,
  isTcgCardPinned,
  openTcgCard,
  scheduleTcgCardClose,
} from "../js/tcg/TcgCardController.js";

const HOVER_OPEN_DELAY = 150;
const HOVER_CLOSE_DELAY = 160;

export default defineComponent({
  name: "TcgCardTooltip",

  components: { GameAsset },

  props: {
    kind: {
      type: String,
      default: "item",
    },
    recordId: {
      type: Number,
      default: 0,
    },
    label: {
      type: String,
      default: "",
    },
    showAsset: {
      type: Boolean,
      default: true,
    },
  },

  data() {
    return {
      openTimer: null as ReturnType<typeof setTimeout> | null,
    };
  },

  computed: {
    ariaLabel(): string {
      const name = this.label || `#${this.recordId}`;

      return `${t("tcg.open")}: ${name}`;
    },
  },

  beforeUnmount() {
    this.cancelOpen();
  },

  methods: {
    t,

    cancelOpen() {
      if (this.openTimer) {
        clearTimeout(this.openTimer);
      }

      this.openTimer = null;
    },

    scheduleOpen() {
      this.cancelOpen();
      cancelTcgCardClose();
      this.openTimer = setTimeout(() => {
        this.openTimer = null;
        this.open(false);
      }, HOVER_OPEN_DELAY);
    },

    open(pinned: boolean) {
      this.cancelOpen();
      openTcgCard({
        kind: this.kind,
        recordId: this.recordId,
        label: this.label,
        anchor: this.$el,
        pinned,
      });
    },

    openPinned() {
      this.open(true);
      focusTcgCard();
    },

    onPointerLeave() {
      this.cancelOpen();

      if (!isTcgCardPinned()) {
        scheduleTcgCardClose(HOVER_CLOSE_DELAY);
      }
    },

    onFocus(event: FocusEvent) {
      const related = event && (event.relatedTarget as any);

      if (
        related &&
        typeof related.closest === "function" &&
        related.closest(".tcg-card-layer")
      ) {
        return;
      }

      this.open(false);
    },

    onBlur() {
      this.cancelOpen();

      if (!isTcgCardPinned()) {
        scheduleTcgCardClose(HOVER_CLOSE_DELAY);
      }
    },

    closeNow() {
      this.cancelOpen();
      closeTcgCard();
    },
  },
});
</script>
