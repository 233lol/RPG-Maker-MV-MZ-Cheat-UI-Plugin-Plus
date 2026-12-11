<template>
  <v-dialog
    :model-value="modelValue"
    max-width="860"
    scrollable
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card
      v-if="profile"
      class="profile-sheet"
      role="document"
      :aria-labelledby="titleId"
    >
      <div class="profile-sheet__header">
        <div class="profile-sheet__art" :aria-label="t('profile.portrait')">
          <figure
            v-if="profile.art.portrait"
            class="profile-sheet__art-frame profile-sheet__art-frame--portrait"
          >
            <game-asset
              kind="actor"
              :record-id="profile.id"
              :label="profile.name"
              :size="88"
            >
            </game-asset>
            <figcaption>{{ t("profile.portrait") }}</figcaption>
          </figure>
          <figure
            v-if="profile.art.character"
            class="profile-sheet__art-frame profile-sheet__art-frame--character"
          >
            <game-asset
              kind="actorSprite"
              :record-id="profile.id"
              :label="profile.name"
              :size="88"
            >
            </game-asset>
            <figcaption>{{ t("profile.character") }}</figcaption>
          </figure>
          <figure
            v-if="profile.art.battler"
            class="profile-sheet__art-frame profile-sheet__art-frame--battler"
          >
            <game-asset
              kind="battler"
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
            {{ t("profile.actorEyebrow", { id: profile.id }) }}
          </p>
          <h2 :id="titleId" class="profile-sheet__name">
            {{ profile.name }}
          </h2>
          <p v-if="profile.nickname" class="profile-sheet__nickname">
            {{ profile.nickname }}
          </p>
          <div class="profile-sheet__tags">
            <span class="profile-sheet__tag">{{ profile.className }}</span>
            <span class="profile-sheet__tag">{{
              t("profile.level", { level: profile.level })
            }}</span>
            <span
              v-if="profile.godMode"
              class="profile-sheet__tag profile-sheet__tag--warning"
              >{{ t("profile.godMode") }}</span
            >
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
            {{ t("profile.biography") }}
          </h3>
          <p>{{ profile.profile || t("profile.noBiography") }}</p>
        </section>

        <div class="profile-sheet__grid">
          <div class="profile-sheet__column">
            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.vitals") }}
              </h3>

              <div class="profile-sheet__vital">
                <span
                  class="profile-sheet__vital-label"
                  :title="t('profile.hp')"
                  ><v-icon size="x-small" aria-hidden="true">mdi-heart</v-icon
                  ><span class="profile-sheet__vital-code">HP</span></span
                >
                <div
                  class="profile-sheet__meter"
                  role="progressbar"
                  :aria-label="t('profile.hp')"
                  :aria-valuemin="0"
                  :aria-valuemax="profile.mhp"
                  :aria-valuenow="profile.hp"
                >
                  <span
                    class="profile-sheet__meter-fill profile-sheet__meter-fill--hp"
                    :style="{ width: hpPercent + '%' }"
                  ></span>
                </div>
                <span class="profile-sheet__vital-value"
                  >{{ profile.hp }} / {{ profile.mhp }}</span
                >
              </div>

              <div class="profile-sheet__vital">
                <span
                  class="profile-sheet__vital-label"
                  :title="t('profile.mp')"
                  ><v-icon size="x-small" aria-hidden="true">mdi-flask</v-icon
                  ><span class="profile-sheet__vital-code">MP</span></span
                >
                <div
                  class="profile-sheet__meter"
                  role="progressbar"
                  :aria-label="t('profile.mp')"
                  :aria-valuemin="0"
                  :aria-valuemax="profile.mmp"
                  :aria-valuenow="profile.mp"
                >
                  <span
                    class="profile-sheet__meter-fill profile-sheet__meter-fill--mp"
                    :style="{ width: mpPercent + '%' }"
                  ></span>
                </div>
                <span class="profile-sheet__vital-value"
                  >{{ profile.mp }} / {{ profile.mmp }}</span
                >
              </div>

              <div class="profile-sheet__vital">
                <span
                  class="profile-sheet__vital-label"
                  :title="t('profile.tp')"
                  ><v-icon size="x-small" aria-hidden="true">mdi-star</v-icon
                  ><span class="profile-sheet__vital-code">TP</span></span
                >
                <div
                  class="profile-sheet__meter"
                  role="progressbar"
                  :aria-label="t('profile.tp')"
                  :aria-valuemin="0"
                  :aria-valuemax="profile.maxTp"
                  :aria-valuenow="profile.tp"
                >
                  <span
                    class="profile-sheet__meter-fill profile-sheet__meter-fill--tp"
                    :style="{ width: tpPercent + '%' }"
                  ></span>
                </div>
                <span class="profile-sheet__vital-value"
                  >{{ profile.tp }} / {{ profile.maxTp }}</span
                >
              </div>

              <div class="profile-sheet__exp">
                <div class="profile-sheet__progress-head">
                  <span>{{
                    t("profile.level", { level: profile.level })
                  }}</span>
                  <span v-if="profile.exp.available">{{
                    t("profile.expProgress", {
                      value: profile.exp.intoLevel,
                      total: profile.exp.required,
                    })
                  }}</span>
                  <span v-else-if="profile.exp.maxed">{{
                    t("profile.levelMax")
                  }}</span>
                  <span v-else>{{
                    t("profile.totalExp", { value: profile.exp.current })
                  }}</span>
                </div>
                <div
                  v-if="profile.exp.available"
                  class="profile-sheet__meter profile-sheet__meter--exp"
                  role="progressbar"
                  :aria-label="t('profile.expShort')"
                  :aria-valuemin="0"
                  :aria-valuemax="profile.exp.required"
                  :aria-valuenow="profile.exp.intoLevel"
                >
                  <span
                    class="profile-sheet__meter-fill profile-sheet__meter-fill--exp"
                    :style="{ width: expPercent + '%' }"
                  ></span>
                </div>
                <p class="profile-sheet__note">
                  {{
                    t("profile.totalExp", {
                      value: profile.exp.current,
                    })
                  }}
                </p>
              </div>
            </section>

            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.attributes") }}
              </h3>
              <dl class="profile-sheet__stats">
                <div
                  v-for="attribute in profile.attributes"
                  :key="attribute.id"
                  class="profile-sheet__stat"
                >
                  <span class="profile-sheet__stat-icon" aria-hidden="true"
                    ><v-icon size="x-small">{{ attribute.icon }}</v-icon></span
                  >
                  <dt>{{ attribute.name }}</dt>
                  <dd>{{ attribute.value }}</dd>
                </div>
              </dl>
            </section>
          </div>

          <div class="profile-sheet__column">
            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.equipment") }}
              </h3>
              <ul class="profile-sheet__equipment">
                <li
                  v-for="slot in profile.equipment"
                  :key="slot.index"
                  :class="{ 'is-empty': slot.empty }"
                >
                  <game-asset
                    v-if="!slot.empty && slot.kind"
                    :kind="slot.kind"
                    :record-id="slot.itemId"
                    :label="slot.name"
                    :size="24"
                  >
                  </game-asset>
                  <span
                    v-else
                    class="profile-sheet__equipment-empty"
                    aria-hidden="true"
                    >·</span
                  >
                  <span class="profile-sheet__equipment-slot">{{
                    slot.slot
                  }}</span>
                  <span class="profile-sheet__equipment-name">{{
                    slot.empty ? t("profile.empty") : slot.name
                  }}</span>
                </li>
                <li v-if="!profile.equipment.length" class="is-empty">
                  <span
                    class="profile-sheet__equipment-empty"
                    aria-hidden="true"
                    >·</span
                  >
                  <span class="profile-sheet__equipment-name">{{
                    t("profile.noEquipment")
                  }}</span>
                </li>
              </ul>
            </section>

            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.skills", { count: profile.skills.length }) }}
              </h3>
              <div class="profile-sheet__pills">
                <span
                  v-for="skill in profile.skills"
                  :key="skill.id"
                  class="profile-sheet__pill"
                >
                  <game-asset
                    kind="skill"
                    :record-id="skill.id"
                    :label="skill.name"
                    :size="18"
                  >
                  </game-asset>
                  <span>{{ skill.name }}</span>
                </span>
                <span
                  v-if="!profile.skills.length"
                  class="profile-sheet__note"
                  >{{ t("profile.noSkills") }}</span
                >
              </div>
            </section>

            <section class="profile-sheet__section">
              <h3 class="profile-sheet__section-title">
                {{ t("profile.states", { count: profile.states.length }) }}
              </h3>
              <div class="profile-sheet__pills">
                <span
                  v-for="state in profile.states"
                  :key="state.id"
                  class="profile-sheet__pill profile-sheet__pill--state"
                >
                  <game-asset
                    kind="state"
                    :record-id="state.id"
                    :label="state.name"
                    :size="18"
                  >
                  </game-asset>
                  <span>{{ state.name }}</span>
                </span>
                <span
                  v-if="!profile.states.length"
                  class="profile-sheet__note"
                  >{{ t("profile.noStates") }}</span
                >
              </div>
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
                >
                  <game-asset
                    v-if="traitIcon(row, index).kind"
                    :kind="traitIcon(row, index).kind"
                    :record-id="traitIcon(row, index).id"
                    :label="item"
                    :size="14"
                  >
                  </game-asset>
                  <v-icon
                    v-else-if="traitIcon(row, index).icon"
                    size="x-small"
                    aria-hidden="true"
                    >{{ traitIcon(row, index).icon }}</v-icon
                  >
                  <span
                    v-else
                    class="profile-sheet__trait-dot"
                    aria-hidden="true"
                  ></span>
                  <span>{{ item }}</span>
                </span>
              </dd>
            </div>
          </dl>
          <p v-else class="profile-sheet__note">
            {{ t("profile.noTraits") }}
          </p>
        </section>
      </div>

      <div class="profile-sheet__footer">
        <span class="profile-sheet__note">{{
          t("profile.readOnlyActor")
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
  name: "ActorProfileDialog",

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
      return `profile-sheet-title-${this.profile ? this.profile.id : "none"}`;
    },

    hpPercent(): number {
      return this.meterPercent(
        this.profile && this.profile.hp,
        this.profile && this.profile.mhp,
      );
    },

    mpPercent(): number {
      return this.meterPercent(
        this.profile && this.profile.mp,
        this.profile && this.profile.mmp,
      );
    },

    tpPercent(): number {
      return this.meterPercent(
        this.profile && this.profile.tp,
        this.profile && this.profile.maxTp,
      );
    },

    expPercent(): number {
      return this.profile && this.profile.exp ? this.profile.exp.percent : 0;
    },
  },

  methods: {
    t,

    meterPercent(value: unknown, max: unknown): number {
      const current = Number(value);
      const limit = Number(max);

      if (!Number.isFinite(current) || !Number.isFinite(limit) || limit <= 0) {
        return 0;
      }

      return Math.max(0, Math.min(100, Math.round((current / limit) * 100)));
    },

    close() {
      this.$emit("update:modelValue", false);
    },

    traitIcon(row: any, index: number | string) {
      const position = Number(index);

      if (row && Array.isArray(row.itemIcons) && row.itemIcons[position]) {
        const icon = row.itemIcons[position];

        return {
          kind: icon.kind as string | undefined,
          id: Number(icon.id) || 0,
          icon: icon.icon as string | undefined,
          dot: !!icon.dot,
        };
      }

      return { dot: true, id: 0 };
    },
  },
});
</script>
