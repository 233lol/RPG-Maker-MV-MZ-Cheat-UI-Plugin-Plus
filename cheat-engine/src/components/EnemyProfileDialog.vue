<template>
  <v-dialog
    :model-value="modelValue"
    max-width="860"
    scrollable
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card
      v-if="profile"
      class="profile-sheet profile-sheet--enemy"
      role="document"
      :aria-labelledby="titleId"
    >
      <div class="profile-sheet__header">
        <div class="profile-sheet__art" :aria-label="t('profile.battler')">
          <figure
            v-if="profile.art.battler"
            class="profile-sheet__art-frame profile-sheet__art-frame--battler"
          >
            <game-asset
              kind="enemy"
              :record-id="profile.id"
              :label="profile.name"
              :size="128"
            >
            </game-asset>
            <figcaption>{{ t("profile.battler") }}</figcaption>
          </figure>
        </div>

        <div class="profile-sheet__identity">
          <p class="profile-sheet__eyebrow">
            {{ t("profile.enemyEyebrow", { id: profile.id }) }}
          </p>
          <h2 :id="titleId" class="profile-sheet__name">
            {{ profile.name }}
          </h2>
          <div class="profile-sheet__tags">
            <span class="profile-sheet__tag"
              >{{ t("profile.expShort") }} {{ profile.exp }}</span
            >
            <span class="profile-sheet__tag"
              >{{ t("profile.gold") }} {{ profile.gold }}</span
            >
            <span class="profile-sheet__tag">{{
              t("profile.actions", { count: profile.actions.length })
            }}</span>
            <span class="profile-sheet__tag">{{
              t("profile.drops", { count: profile.drops.length })
            }}</span>
          </div>
        </div>

        <button
          type="button"
          class="cheat-icon-button profile-sheet__close"
          :title="t('profile.close')"
          :aria-label="t('profile.close')"
          @click="close"
        >
          <v-icon size="small">mdi-close</v-icon>
        </button>
      </div>

      <div class="profile-sheet__body">
        <section class="profile-sheet__bio">
          <h3 class="profile-sheet__section-title">
            {{ t("profile.enemyDescription") }}
          </h3>
          <p>{{ profile.description || t("profile.noEnemyDescription") }}</p>
        </section>

        <div class="profile-sheet__grid">
          <div class="profile-sheet__column">
            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.rewards") }}
              </h3>
              <dl class="profile-sheet__stats profile-sheet__stats--rewards">
                <div class="profile-sheet__stat">
                  <dt>{{ t("profile.expShort") }}</dt>
                  <dd>{{ profile.exp }}</dd>
                </div>
                <div class="profile-sheet__stat">
                  <dt>{{ t("profile.gold") }}</dt>
                  <dd>{{ profile.gold }}</dd>
                </div>
              </dl>
            </section>

            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.attributes") }}
              </h3>
              <dl v-if="profile.attributes.length" class="profile-sheet__stats">
                <div
                  v-for="attribute in profile.attributes"
                  :key="attribute.id"
                  class="profile-sheet__stat"
                >
                  <dt>{{ attribute.name }}</dt>
                  <dd>{{ attribute.value }}</dd>
                </div>
              </dl>
              <p v-else class="profile-sheet__note">
                {{ t("profile.noAttributes") }}
              </p>
            </section>
          </div>

          <div class="profile-sheet__column">
            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.actions", { count: profile.actions.length }) }}
              </h3>
              <ul v-if="profile.actions.length" class="profile-sheet__list">
                <li v-for="action in profile.actions" :key="action.index">
                  <game-asset
                    kind="skill"
                    :record-id="action.skillId"
                    :label="action.name"
                    :size="22"
                  >
                  </game-asset>
                  <span class="profile-sheet__list-name">{{
                    action.name
                  }}</span>
                  <span class="profile-sheet__list-detail"
                    >{{ action.condition }} ·
                    {{ t("profile.rating", { value: action.rating }) }}</span
                  >
                  <div
                    v-if="
                      action.mpCost ||
                      action.tpCost ||
                      action.elementName ||
                      action.formula ||
                      action.repeats > 1 ||
                      action.successRate !== 100
                    "
                    class="profile-sheet__action-meta text-caption text-medium-emphasis"
                  >
                    <span v-if="action.mpCost || action.tpCost">
                      {{
                        t("profile.actionCost", {
                          mp: action.mpCost,
                          tp: action.tpCost,
                        })
                      }}
                    </span>
                    <span
                      v-if="action.repeats > 1 || action.successRate !== 100"
                    >
                      {{
                        t("profile.actionChance", {
                          rate: action.successRate,
                          repeats: action.repeats,
                        })
                      }}
                    </span>
                    <span v-if="action.elementName">
                      {{
                        t("profile.actionElement", { name: action.elementName })
                      }}
                    </span>
                    <span v-if="action.formula" class="profile-sheet__formula">
                      {{
                        t("profile.actionFormula", { formula: action.formula })
                      }}
                    </span>
                  </div>
                </li>
              </ul>
              <p v-else class="profile-sheet__note">
                {{ t("profile.noActions") }}
              </p>
            </section>

            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.drops", { count: profile.drops.length }) }}
              </h3>
              <ul v-if="profile.drops.length" class="profile-sheet__list">
                <li v-for="drop in profile.drops" :key="drop.index">
                  <game-asset
                    :kind="drop.kind"
                    :record-id="drop.itemId"
                    :label="drop.name"
                    :size="22"
                  >
                  </game-asset>
                  <span class="profile-sheet__list-name">{{ drop.name }}</span>
                  <span class="profile-sheet__list-detail">{{
                    drop.chanceText
                  }}</span>
                </li>
              </ul>
              <p v-else class="profile-sheet__note">
                {{ t("profile.noDrops") }}
              </p>
            </section>
          </div>
        </div>

        <section class="profile-sheet__traits">
          <h3 class="profile-sheet__section-title">
            {{ t("profile.traits", { count: profile.traits.length }) }}
          </h3>
          <dl v-if="profile.traits.length" class="profile-sheet__trait-list">
            <div
              v-for="row in profile.traits"
              :key="row.id"
              class="profile-sheet__trait"
            >
              <dt>{{ row.label }}</dt>
              <dd>
                <span
                  v-for="(item, index) in row.items"
                  :key="index"
                  class="profile-sheet__trait-item"
                  >{{ item }}</span
                >
              </dd>
            </div>
          </dl>
          <p v-else class="profile-sheet__note">
            {{ t("profile.noEnemyTraits") }}
          </p>
        </section>
      </div>

      <div class="profile-sheet__footer">
        <span class="profile-sheet__note">{{
          t("profile.readOnlyEnemy")
        }}</span>
        <v-btn variant="text" size="small" @click="close">{{
          t("profile.close")
        }}</v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";
import GameAsset from "./GameAsset.vue";

export default defineComponent({
  name: "EnemyProfileDialog",

  components: { GameAsset },

  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
    profile: {
      type: Object,
      default: null,
    },
  },

  emits: ["update:modelValue"],

  computed: {
    titleId(): string {
      return `enemy-profile-title-${this.profile ? this.profile.id : "none"}`;
    },
  },

  methods: {
    t,

    close() {
      this.$emit("update:modelValue", false);
    },
  },
});
</script>
