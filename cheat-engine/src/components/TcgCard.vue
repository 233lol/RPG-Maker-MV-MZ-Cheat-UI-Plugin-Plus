<template>
  <article
    v-if="card"
    ref="root"
    class="tcg-card"
    :class="[
      'tcg-card--' + card.accent,
      rarityClass,
      foilClass,
      { 'is-flipped': flipped },
    ]"
    role="group"
    tabindex="0"
    :aria-label="ariaLabel"
    @keydown="onKeydown"
  >
    <div class="tcg-card__deck">
      <section
        class="tcg-card__face tcg-card__front"
        :class="{ 'has-details': badges.length || facts.length }"
        :aria-hidden="flipped ? 'true' : 'false'"
        @click.stop="requestFlip"
      >
        <div class="tcg-card__sheen" aria-hidden="true"></div>
        <span class="tcg-card__watermark" aria-hidden="true">{{
          monogram
        }}</span>

        <header class="tcg-card__head">
          <div class="tcg-card__eyebrow">{{ card.eyebrow }}</div>
          <span
            v-if="card.rarity"
            class="tcg-card__rarity"
            :data-rarity="card.rarity.key"
            >{{ card.rarity.label }}</span
          >
          <span
            v-else-if="card.accentLabel"
            class="tcg-card__rarity tcg-card__rarity--plain"
            >{{ card.accentLabel }}</span
          >
        </header>

        <div class="tcg-card__identity">
          <div
            class="tcg-card__art"
            :class="{ 'tcg-card__art--emblem': card.kind === 'class' }"
          >
            <game-asset
              v-if="card.kind !== 'class'"
              :kind="card.kind"
              :record-id="card.id"
              :label="card.title"
              :size="58"
            >
            </game-asset>
            <span v-else class="tcg-card__monogram" aria-hidden="true">{{
              monogram
            }}</span>
          </div>
          <div class="tcg-card__heading">
            <h3 class="tcg-card__name">{{ card.title }}</h3>
            <p class="tcg-card__subtitle">{{ card.category }}</p>
          </div>
        </div>

        <div v-if="stats.length" class="tcg-card__stats">
          <div
            v-for="stat in stats"
            :key="stat.label"
            class="tcg-card__stat"
            :class="'tcg-card__stat--' + stat.tone"
          >
            <span class="tcg-card__stat-label">{{ stat.label }}</span>
            <strong class="tcg-card__stat-value">{{ stat.value }}</strong>
          </div>
        </div>

        <p v-if="card.description" class="tcg-card__flavor">
          {{ card.description }}
        </p>
        <p v-else class="tcg-card__flavor tcg-card__flavor--empty">
          {{ t("tcg.emptyDescription") }}
        </p>

        <template v-if="badges.length">
          <div class="tcg-card__mini-title">
            {{ t("tcg.section.traits") }}
          </div>
          <div class="tcg-card__badges" :aria-label="t('tcg.section.traits')">
            <span
              v-for="(badge, index) in badges"
              :key="index"
              class="tcg-card__badge"
              :class="'tcg-card__badge--' + badge.tone"
            >
              <span class="tcg-card__badge-dot" aria-hidden="true"></span>
              <span class="tcg-card__badge-label">{{ badge.label }}</span>
            </span>
          </div>
        </template>

        <template v-if="facts.length">
          <div class="tcg-card__mini-title">
            {{ t("common.sectionInfo") }}
          </div>
          <div class="tcg-card__facts">
            <div v-for="fact in facts" :key="fact.label" class="tcg-card__fact">
              <span>{{ fact.label }}</span><strong>{{ fact.value }}</strong>
            </div>
          </div>
        </template>

        <div class="tcg-card__grow" aria-hidden="true"></div>

        <footer class="tcg-card__foot">
          <span class="tcg-card__serial">{{ card.serial }}</span>
          <span v-if="footerFacts" class="tcg-card__footer-facts">{{
            footerFacts
          }}</span>
        </footer>
      </section>

      <section
        class="tcg-card__face tcg-card__back"
        :aria-hidden="flipped ? 'false' : 'true'"
      >
        <div class="tcg-card__sheen" aria-hidden="true"></div>
        <span
          class="tcg-card__watermark tcg-card__watermark--back"
          aria-hidden="true"
          >{{ monogram }}</span
        >

        <header class="tcg-card__head tcg-card__head--back">
          <div class="tcg-card__eyebrow">
            {{ card.eyebrow }} · {{ card.category }}
          </div>
          <strong class="tcg-card__back-title">{{ card.title }}</strong>
        </header>

        <div class="tcg-card__back-body">
          <div
            v-for="section in card.sections"
            :key="section.title"
            class="tcg-card__section"
          >
            <h4 class="tcg-card__section-title">{{ section.title }}</h4>
            <p v-if="section.text" class="tcg-card__section-text">
              {{ section.text }}
            </p>
            <dl class="tcg-card__rows">
              <div
                v-for="(row, index) in section.rows"
                :key="index"
                class="tcg-card__row"
              >
                <dt>{{ row.label }}</dt>
                <dd>{{ row.value }}</dd>
              </div>
            </dl>
          </div>
          <p v-if="!card.sections.length" class="tcg-card__empty">
            {{ t("tcg.noSections") }}
          </p>
        </div>

        <footer class="tcg-card__foot">
          <span class="tcg-card__serial">{{ card.serial }}</span>
        </footer>
      </section>
    </div>

    <div class="tcg-card__actions">
      <button
        type="button"
        class="tcg-card__flip"
        :aria-pressed="flipped ? 'true' : 'false'"
        @click.stop="requestFlip"
      >
        <v-icon size="small" aria-hidden="true">mdi-cached</v-icon>
        <span>{{ flipped ? t("tcg.showFront") : t("tcg.flip") }}</span>
      </button>
      <span class="tcg-card__hint" aria-hidden="true">{{ t("tcg.hint") }}</span>
    </div>
  </article>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";
import GameAsset from "./GameAsset.vue";

export default defineComponent({
  name: "TcgCard",

  components: { GameAsset },

  props: {
    card: {
      type: Object,
      required: true,
    },
    side: {
      type: String,
      default: "front",
    },
  },

  emits: ["flip", "close"],

  computed: {
    flipped(): boolean {
      return this.side === "back";
    },

    rarityClass(): string {
      return this.card && this.card.rarity
        ? ` tcg-card--rarity-${this.card.rarity.key}`
        : "";
    },

    foilClass(): string {
      return this.card && this.card.rarity && this.card.rarity.foil
        ? " tcg-card--foil"
        : "";
    },

    monogram(): string {
      const title = String((this.card && this.card.title) || "").trim();

      return title ? title.charAt(0).toUpperCase() : "?";
    },

    stats(): any[] {
      return Array.isArray(this.card && this.card.stats) ? this.card.stats : [];
    },

    badges(): any[] {
      return Array.isArray(this.card && this.card.badges)
        ? this.card.badges
        : [];
    },

    facts(): any[] {
      return Array.isArray(this.card && this.card.facts) ? this.card.facts : [];
    },

    footerFacts(): string {
      const footer = this.card && this.card.footer;

      return Array.isArray(footer) ? footer.join(" · ") : "";
    },

    ariaLabel(): string {
      if (!this.card) {
        return "";
      }

      return `${this.card.eyebrow}: ${this.card.title}`;
    },
  },

  methods: {
    t,

    focusCard() {
      const root = this.$refs.root as any;

      if (root && typeof root.focus === "function") {
        root.focus();
      }
    },

    requestFlip() {
      this.$emit("flip");
    },

    onKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.$emit("close");
        return;
      }

      if (event.key === "Enter" || event.key === " " || event.key === "Space") {
        event.preventDefault();
        event.stopPropagation();
        this.requestFlip();
      }
    },
  },
});
</script>
