<template>
  <div
    :class="[
      'pagination-footer',
      'd-flex',
      'align-center',
      'justify-space-between',
      wrapperClass,
    ]"
  >
    <div
      v-if="showPageSize"
      class="pagination-footer__size d-flex align-center"
    >
      <span class="text-body-small text-no-wrap flex-shrink-0 mr-2">{{
        perPageLabel
      }}</span>
      <v-select
        :model-value="itemsPerPage"
        :items="resolvedItemsPerPageOptions"
        hide-details
        class="page-size-select flex-shrink-0"
        :style="{ width: selectWidth }"
        @update:model-value="$emit('update:itemsPerPage', $event)"
      >
      </v-select>
    </div>
    <div v-else-if="showRange" class="text-body-small text-no-wrap">
      {{ rangeText }}
    </div>

    <div class="pagination-footer__nav d-flex align-center ga-2">
      <span
        v-if="showPageSize && showRange"
        class="pagination-footer__range text-body-small text-no-wrap"
      >
        {{ rangeText }}
      </span>
      <v-pagination
        v-if="showPagination"
        :model-value="page"
        :length="resolvedPageCount"
        density="compact"
        :total-visible="totalVisible"
        size="small"
        @update:model-value="$emit('update:page', $event)"
      >
      </v-pagination>
      <span v-if="showPagination" class="pagination-footer__jump">
        <page-jump
          :page="page"
          :page-count="resolvedPageCount"
          @jump="$emit('jump', $event)"
        >
        </page-jump>
      </span>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import PageJump from "./PageJump.vue";
import {
  getItemsPerPageOptions,
  getPageBounds,
} from "../js/PaginationHelper.js";
import { isAutoItemsPerPage } from "../js/AutoPageSize.js";
import { t } from "../js/strings.js";

// 统一的表格底部分页栏。
//
// 各面板原本各自复制了一份「每页 N 条 / 当前范围 / 页码 / 跳转」的模板，
// 这里集中在一处，避免修改分页行为时漏改某个面板。
export default defineComponent({
  name: "PaginationFooter",

  components: { PageJump },

  props: {
    total: {
      type: Number,
      default: 0,
    },
    page: {
      type: Number,
      default: 1,
    },
    itemsPerPage: {
      type: Number,
      default: 5,
    },
    // 「自动」时真正用于分页的行数，由面板按可用高度测量传入。
    autoItemsPerPage: {
      type: Number,
      default: 0,
    },
    // 某些面板（例如技能按角色分页）的页数不是从 total 直接算出来的。
    pageCount: {
      type: Number,
      default: null as any,
    },
    itemsPerPageOptions: {
      type: Array,
      default: () => [],
    },
    totalVisible: {
      type: Number,
      default: 5,
    },
    showPageSize: {
      type: Boolean,
      default: true,
    },
    showRange: {
      type: Boolean,
      default: true,
    },
    showPagination: {
      type: Boolean,
      default: true,
    },
    selectWidth: {
      type: String,
      default: "90px",
    },
    wrapperClass: {
      type: String,
      default: "pa-2",
    },
  },

  emits: ["update:page", "update:itemsPerPage", "jump"],

  computed: {
    perPageLabel() {
      return t("common.perPage");
    },

    resolvedItemsPerPageOptions() {
      return this.itemsPerPageOptions.length > 0
        ? this.itemsPerPageOptions
        : getItemsPerPageOptions();
    },

    // 「自动」(-2) 只是选择项上的状态，范围 / 页数必须用测量出的行数。
    effectiveItemsPerPage() {
      return isAutoItemsPerPage(this.itemsPerPage) && this.autoItemsPerPage > 0
        ? this.autoItemsPerPage
        : this.itemsPerPage;
    },

    bounds() {
      const perPage = this.effectiveItemsPerPage ?? this.itemsPerPage;

      return getPageBounds(this.total, this.page, perPage);
    },

    resolvedPageCount() {
      const bounds = this.bounds;
      return this.pageCount == null ? bounds.pageCount : this.pageCount;
    },

    rangeText() {
      const bounds = this.bounds;
      return `${bounds.start}-${bounds.stop} / ${this.total}`;
    },
  },
});
</script>
