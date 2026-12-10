<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.general')" icon="mdi-hammer-screwdriver">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <section-card
      :title="t('common.sectionStatus')"
      icon="mdi-toggle-switch-outline"
    >
      <div class="d-flex flex-wrap align-center" style="gap: 2px 18px">
        <v-checkbox
          v-model="noClip"
          class="flex-grow-0"
          density="compact"
          hide-details
          :label="t('general.noClip')"
          @change="onNoClipChange"
        >
        </v-checkbox>
        <v-checkbox
          v-model="mouseTeleport"
          class="flex-grow-0"
          density="compact"
          hide-details
          :label="t('general.mouseTeleport')"
          @change="onMouseTeleportChange"
        >
        </v-checkbox>
      </div>
    </section-card>

    <section-card :title="t('common.sectionOptions')" icon="mdi-tune">
      <v-text-field
        v-model="gold"
        :label="t('general.gold')"
        hide-details
        @change="onGoldChange"
        @focus="$event.target.select()"
        @keydown.stop
      >
      </v-text-field>

      <div class="mt-3">
        <v-slider
          v-model="speed"
          :min="minSpeed"
          :max="maxSpeed"
          :step="stepSpeed"
          :thumb-label="true"
          hide-details
          @end="onSpeedChange"
        >
          <template #prepend>
            <span
              class="text-medium-emphasis align-self-center mr-2 text-body-medium"
              style="white-space: nowrap"
              >{{ t("general.moveSpeed") }}</span
            >
            <v-btn
              icon
              size="x-small"
              variant="text"
              :aria-label="t('general.moveSpeed')"
              @click="addSpeed(-stepSpeed)"
            >
              <v-icon size="small">mdi-chevron-left</v-icon>
            </v-btn>
          </template>
          <template #append>
            <v-btn
              icon
              size="x-small"
              variant="text"
              :aria-label="t('general.moveSpeed')"
              @click="addSpeed(stepSpeed)"
            >
              <v-icon size="small">mdi-chevron-right</v-icon>
            </v-btn>
            <span class="text-medium-emphasis align-self-center ml-1">{{
              speed.toFixed(1)
            }}</span>
          </template>
        </v-slider>
        <v-checkbox
          v-model="fixSpeed"
          class="pt-0"
          hide-details
          density="compact"
          :label="t('general.fixedSpeed')"
          @change="onSpeedChange"
        >
        </v-checkbox>
      </div>

      <div class="mt-3">
        <v-slider
          v-model="gameSpeed"
          :min="minGameSpeed"
          :max="maxGameSpeed"
          :step="stepGameSpeed"
          :thumb-label="true"
          hide-details
          @end="onGameSpeedChange"
        >
          <template #prepend>
            <span
              class="text-medium-emphasis align-self-center mr-2 text-body-medium"
              style="white-space: nowrap"
              >{{ t("general.gameSpeed") }}</span
            >
            <v-btn
              icon
              size="x-small"
              variant="text"
              :aria-label="t('general.gameSpeed')"
              @click="addGameSpeed(-stepGameSpeed)"
            >
              <v-icon size="small">mdi-chevron-left</v-icon>
            </v-btn>
          </template>
          <template #append>
            <v-btn
              icon
              size="x-small"
              variant="text"
              :aria-label="t('general.gameSpeed')"
              @click="addGameSpeed(stepGameSpeed)"
            >
              <v-icon size="small">mdi-chevron-right</v-icon>
            </v-btn>
            <span class="text-medium-emphasis align-self-center ml-1"
              >x{{ gameSpeed.toFixed(1) }}</span
            >
            <v-btn
              icon
              size="x-small"
              variant="text"
              :aria-label="t('common.restoreDefault')"
              @click="setGameSpeed(1)"
            >
              <v-icon size="small">mdi-restore</v-icon>
            </v-btn>
          </template>
        </v-slider>
        <div class="d-flex flex-wrap align-center" style="gap: 2px 18px">
          <v-checkbox
            v-model="applyAllForGameSpeed"
            hide-details
            density="compact"
            :label="t('general.allScenes')"
            @change="onApplyAllForGameSpeedChange"
          >
          </v-checkbox>
          <v-checkbox
            v-model="applyBattleForGameSpeed"
            hide-details
            density="compact"
            :label="t('general.inBattle')"
            @change="onApplyBattleForGameSpeedChange"
          >
          </v-checkbox>
        </div>
      </div>
    </section-card>

    <section-card :title="t('general.quickActions')" icon="mdi-flash-outline">
      <div class="cheat-action-grid">
        <v-btn color="primary" variant="tonal" @click="gotoTitle">{{
          t("general.backToTitle")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click="toggleSaveScene">{{
          t("general.saveScene")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click="toggleLoadScene">{{
          t("general.loadScene")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click="forceSave">{{
          t("general.forceSave")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click="victory">{{
          t("general.victory")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click="recoverAllParty">{{
          t("general.recoverParty")
        }}</v-btn>
        <v-btn
          color="primary"
          variant="tonal"
          @click="changeAllEnemyHealth(1)"
          >{{ t("general.enemyHp1") }}</v-btn
        >
      </div>
    </section-card>

    <section-card :title="t('common.sectionTools')" icon="mdi-toolbox-outline">
      <div class="cheat-action-grid">
        <v-btn variant="outlined" @click="inspectCurrentEvent">{{
          t("general.inspectEvent")
        }}</v-btn>
        <v-btn variant="outlined" @click="openDebugRepl">{{
          t("general.openRepl")
        }}</v-btn>
        <v-btn variant="outlined" @click="openDebugMenu">{{
          t("general.debugMenu")
        }}</v-btn>
        <v-btn variant="outlined" @click="openDevTools">{{
          t("general.openDevTools")
        }}</v-btn>
        <v-btn variant="outlined" @click="openPopoutWindow">{{
          t("general.popout")
        }}</v-btn>
      </div>
    </section-card>

    <section-card :title="t('general.language')" icon="mdi-translate">
      <div class="d-flex align-center flex-wrap" style="gap: 8px">
        <v-menu location="top" :attach="'#app'" :min-width="0">
          <template #activator="{ props }">
            <v-btn
              v-bind="props"
              size="x-small"
              variant="tonal"
              class="text-none"
              append-icon="mdi-menu-down"
            >
              {{ localeTitle }}
            </v-btn>
          </template>
          <v-list
            density="compact"
            :selected="[locale]"
            class="cheat-locale-menu py-0"
          >
            <v-list-item
              v-for="option in localeOptions"
              :key="option.value"
              :value="option.value"
              density="compact"
              class="cheat-locale-menu-item"
              @click="onLocaleChange(option.value)"
            >
              <v-list-item-title>{{ option.title }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
        <v-spacer></v-spacer>
        <a
          :href="versionUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="text-caption text-medium-emphasis"
          style="text-decoration: none"
          @click="openVersionLink"
        >
          {{ versionLabel }}
        </a>
      </div>
    </section-card>

    <v-dialog v-model="showEventInspectDialog" max-width="1200" persistent>
      <v-card>
        <v-card-title class="d-flex align-center">
          <span class="text-title-medium">{{
            t("general.inspector.title", {
              id: inspectedEventId === null ? "-" : inspectedEventId,
            })
          }}</span>
          <v-spacer></v-spacer>
          <v-btn
            icon
            size="small"
            variant="text"
            @click="closeEventInspectDialog"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-sheet
            border
            class="pa-0"
            style="max-height: 620px; overflow-y: auto; font-size: 12px"
          >
            <div
              v-if="inspectedEventRows.length === 0"
              class="pa-4 text-medium-emphasis"
            >
              {{ inspectedEventMessage || t("general.inspector.empty") }}
            </div>
            <div v-else>
              <div
                class="d-flex px-3 py-1 font-weight-bold"
                style="
                  border-bottom: 1px solid var(--cheat-divider-strong);
                  position: sticky;
                  top: 0;
                  z-index: 1;
                "
              >
                <div style="width: 60px">
                  {{ t("general.inspector.index") }}
                </div>
                <div style="width: 70px">{{ t("general.inspector.code") }}</div>
                <div class="flex-grow-1">
                  {{ t("general.inspector.command") }}
                </div>
              </div>
              <div
                v-for="row in inspectedEventRows"
                :key="row.index"
                :ref="'eventRow-' + row.index"
                class="d-flex px-3 py-1"
                :style="{
                  borderBottom: '1px solid var(--cheat-divider)',
                  backgroundColor:
                    row.index === inspectedEventCurrentIndex
                      ? 'var(--cheat-accent-soft)'
                      : 'transparent',
                }"
              >
                <div style="width: 60px" class="text-medium-emphasis">
                  {{ row.index }}
                </div>
                <div style="width: 70px" class="text-primary">
                  {{ row.codeText }}
                </div>
                <div
                  class="flex-grow-1"
                  :style="{ paddingLeft: row.indentPx + 'px' }"
                >
                  <div class="font-weight-bold text-uppercase">
                    {{ row.commandName }}
                  </div>
                  <div
                    style="
                      margin-top: 2px;
                      white-space: pre-wrap;
                      word-break: break-word;
                    "
                    v-html="row.paramHtml"
                  ></div>
                </div>
              </div>
            </div>
          </v-sheet>
        </v-card-text>
      </v-card>
    </v-dialog>

    <v-dialog v-model="showDebugReplDialog" max-width="1200" persistent>
      <v-card ref="debugReplCard" @keydown.stop @keyup.stop @keypress.stop>
        <v-card-title class="d-flex align-center">
          <span class="text-title-medium">{{ t("general.repl.title") }}</span>
          <v-spacer></v-spacer>
          <v-btn
            size="x-small"
            color="primary"
            variant="tonal"
            @click="runRepl"
            >{{ t("general.repl.run") }}</v-btn
          >
          <v-btn size="x-small" variant="text" @click="clearReplOutput">{{
            t("general.repl.clearOutput")
          }}</v-btn>
          <v-btn icon size="small" variant="text" @click="closeDebugRepl">
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-textarea
            v-model="replInput"
            :label="t('general.repl.input')"
            auto-grow
            rows="10"
            hide-details
            @keydown.ctrl.enter.stop.prevent="runRepl"
            @keydown.meta.enter.stop.prevent="runRepl"
            @keydown.stop
            @keyup.stop
            @keypress.stop
            style="font-family: monospace; font-size: 12px"
          >
          </v-textarea>

          <div class="mt-3 mb-1 text-body-small">
            {{ t("general.repl.output") }}
          </div>
          <v-textarea
            :model-value="replOutputText"
            auto-grow
            rows="23"
            readonly
            hide-details
            @keydown.stop
            @keyup.stop
            @keypress.stop
            style="font-family: monospace; font-size: 12px"
          >
          </v-textarea>
        </v-card-text>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import {
  GeneralCheat,
  GameSpeedCheat,
  SpeedCheat,
  SceneCheat,
  SaveCheat,
  BattleCheat,
} from "../js/CheatHelper.js";

import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
import { requireGameReady } from "../js/GameState.js";
import * as CheatWindowPopout from "../js/CheatWindowPopout.js";
import * as MouseTeleport from "../js/MouseTeleport.js";
import interpretCodes from "../js/eventCodes.js";
import { writeGold } from "../js/game-system/stats.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { saveLocale } from "../js/LocaleService.js";
import { getAvailableLocales, getLocale, setLocale, t } from "../js/strings.js";
import * as BuildVersion from "../version.js";
import { defineComponent } from "../libs/vue.js";

// shiki 体积较大，改为首次使用时动态加载并缓存，避免随面板启动解析
let codeToHtmlPromise: Promise<
  typeof import("../libs/shiki.bundle.mjs").codeToHtml
> | null = null;
function loadCodeToHtml() {
  if (!codeToHtmlPromise) {
    codeToHtmlPromise = import("../libs/shiki.bundle.mjs").then(
      (m) => m.codeToHtml,
    );
  }
  return codeToHtmlPromise;
}

function escapeHtml(text: any): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// 高亮半径：只对当前执行位置附近 ±20 行跑 shiki，其余行输出已转义的纯文本，
// 避免几百条指令并发高亮把主线程卡死
const HIGHLIGHT_RADIUS = 20;

function plainParamHtml(text: any): string {
  return `<pre style="margin:0; white-space:pre-wrap; word-break:break-word;">${escapeHtml(text)}</pre>`;
}

export default defineComponent({
  name: "GeneralPanel",

  mixins: [gameDataWatcherMixin],

  components: { RefreshButton, PanelHeader, SectionCard },

  data() {
    return {
      locale: getLocale(),
      localeOptions: getAvailableLocales(),

      noClip: false,
      mouseTeleport: false,
      gold: 0,
      speed: 0,
      fixSpeed: false,

      minSpeed: 1,
      maxSpeed: 10,
      stepSpeed: 0.5,

      gameSpeed: 1,
      minGameSpeed: 0.1,
      maxGameSpeed: 10,
      stepGameSpeed: 0.1,
      applyAllForGameSpeed: false,
      applyBattleForGameSpeed: false,

      showEventInspectDialog: false,
      inspectedEventId: null as any,
      inspectedEventCurrentIndex: -1,
      inspectedEventRows: [] as any[],
      inspectedEventMessage: "",

      showDebugReplDialog: false,
      replInput: "$gameMap.mapId()",
      replOutputEntries: [] as any[],
      replGlobalKeyGuard: null as any,
      popupEscapeKeyGuard: null as any,
    };
  },

  created() {
    this.initializeVariables();
  },

  deactivated() {
    // 弹窗通过 teleport 挂在 #app 上，面板被 keep-alive 隐藏后仍会浮在游戏上。
    // 切走时直接关闭，并立即摘掉全局键盘守卫（watcher 是异步的，不能只靠它）。
    this.closeEventInspectDialog();
    this.closeDebugRepl();
    this.disableReplGlobalKeyGuard();
    this.disablePopupEscapeKeyGuard();
  },

  watch: {
    showEventInspectDialog() {
      this.updatePopupEscapeKeyGuard();
    },

    showDebugReplDialog(newValue: boolean) {
      if (newValue) {
        this.enableReplGlobalKeyGuard();
      } else {
        this.disableReplGlobalKeyGuard();
      }

      this.updatePopupEscapeKeyGuard();
    },
  },

  beforeUnmount() {
    this.disableReplGlobalKeyGuard();
    this.disablePopupEscapeKeyGuard();
  },

  methods: {
    t,

    onLocaleChange(locale: string) {
      if (!locale || locale === getLocale()) {
        return;
      }

      saveLocale(locale);
      // 只切换运行时语言；t() 的响应式版本号会让界面自动更新，
      // 不重载游戏窗口，也不重建作弊窗口。
      this.locale = locale;
      setLocale(locale);
    },

    initializeVariables() {
      // 键盘监听在 app 挂载时就绑定了，读档 / 加载转圈（MZ 还要初始化 effekseer
      // WASM）这段窗口里 $gamePlayer、$gameParty 还不存在。这里用默认值兜底 ——
      // 否则 created() 抛错会让整个「常用」面板挂掉、整块空白，而用户很难
      // 联想到是作弊面板的问题。
      // 4 是引擎自己的默认移动速度（Game_CharacterBase.initialize）。
      this.noClip = $gamePlayer ? $gamePlayer._through : false;
      this.mouseTeleport = MouseTeleport.isMouseTeleportEnabled();
      this.speed = $gamePlayer ? $gamePlayer.moveSpeed() : 4;
      this.fixSpeed = SpeedCheat.isFixed();
      this.gold = $gameParty ? $gameParty._gold : 0;

      this.gameSpeed = GameSpeedCheat.getRate();
      const gameSpeedSceneOption = GameSpeedCheat.getSceneOption();
      if (gameSpeedSceneOption === GameSpeedCheat.sceneOptions().all) {
        this.applyAllForGameSpeed = true;
      } else if (
        gameSpeedSceneOption === GameSpeedCheat.sceneOptions().battle
      ) {
        this.applyBattleForGameSpeed = true;
      }
    },

    onNoClipChange() {
      GeneralCheat.toggleNoClip();
      this.initializeVariables();
    },

    onMouseTeleportChange() {
      MouseTeleport.setMouseTeleportEnabled(this.mouseTeleport, true);
      this.initializeVariables();
    },

    onSpeedChange() {
      SpeedCheat.setSpeed(this.speed, this.fixSpeed);
      SpeedCheat.__writeSettings(this.speed, this.fixSpeed);
      this.initializeVariables();
    },

    addSpeed(amount: number) {
      this.speed = Math.min(
        Math.max(this.speed + amount, this.minSpeed),
        this.maxSpeed,
      );
      this.onSpeedChange();
    },

    onGoldChange() {
      const value = Number(this.gold);

      // 空字符串会被 Number("") 转成 0，旧逻辑会把金币直接清零；
      // 非法输入也不会回滚显示，输入框会一直停在校验失败的值上。
      if (
        this.gold === "" ||
        this.gold === null ||
        this.gold === undefined ||
        !Number.isInteger(value) ||
        value < 0
      ) {
        this.initializeVariables();
        return;
      }

      if (!$gameParty) {
        Alert.warn(t("general.partyNotReady"));
        this.initializeVariables();
        return;
      }

      // 写回逻辑与「游戏统计」面板共用，避免两处各自的 diff / 回退行为分叉。
      const result = writeGold($gameParty, value);

      if (!result.ok) {
        Alert.warn(
          t("gameSystem.writeFailed", {
            label: t("general.gold"),
            message: result.message || "",
          }),
        );
      }

      this.initializeVariables();
    },

    gotoTitle() {
      SceneCheat.gotoTitle();
    },

    toggleSaveScene() {
      SceneCheat.toggleSaveScene();
    },

    toggleLoadScene() {
      SceneCheat.toggleLoadScene();
    },

    forceSave() {
      SaveCheat.forceSave();
    },

    victory() {
      BattleCheat.victory();
    },

    recoverAllParty() {
      BattleCheat.recoverAllParty();
    },

    changeAllEnemyHealth(newHp: any) {
      BattleCheat.changeAllEnemyHealth(newHp);
    },

    async inspectCurrentEvent() {
      // 连续点击时，先发后到的旧请求不能覆盖新结果
      const token = (this.__eventInspectToken || 0) + 1;
      this.__eventInspectToken = token;

      const commandIndex = this.getCurrentEventCommandIndex();

      try {
        const eventId = this.getCurrentEventId();
        this.inspectedEventId = eventId;
        this.inspectedEventCurrentIndex = commandIndex;

        if (!eventId || eventId <= 0) {
          if (token !== this.__eventInspectToken) {
            return;
          }

          this.inspectedEventRows = [];
          this.inspectedEventMessage = t("general.inspector.noEvent");
          this.showEventInspectDialog = true;
          return;
        }

        const eventObject = $gameMap.event(eventId);
        const pageData =
          eventObject && eventObject.page ? eventObject.page() : null;

        const rows = await this.formatEventListEntries(
          pageData && pageData.list ? pageData.list : [],
          commandIndex,
        );

        if (token !== this.__eventInspectToken) {
          return;
        }

        this.inspectedEventRows = rows;
        this.inspectedEventMessage =
          this.inspectedEventRows.length === 0
            ? t("general.inspector.empty")
            : "";
      } catch (error: any) {
        if (token !== this.__eventInspectToken) {
          return;
        }

        this.inspectedEventRows = [];
        this.inspectedEventMessage = t("general.inspector.error", {
          message: String(error),
        });
      }

      if (token !== this.__eventInspectToken) {
        return;
      }

      this.showEventInspectDialog = true;
      this.$nextTick(() => {
        window.requestAnimationFrame(() => {
          this.scrollToCurrentEventEntry();
        });
      });
    },

    closeEventInspectDialog() {
      this.showEventInspectDialog = false;
    },

    getCurrentEventId(): number {
      // 标题画面 / 启动阶段还没有 $gameMap，按钮又是常驻的；
      // 这里必须容错，否则点「事件检查」会在 try 之前直接抛错。
      if (typeof $gameMap === "undefined" || !$gameMap) {
        return 0;
      }

      const interpreter = $gameMap._interpreter;

      if (!interpreter || typeof interpreter.eventId !== "function") {
        return 0;
      }

      return Number(interpreter.eventId()) || 0;
    },

    getCurrentEventCommandIndex(): number {
      if (typeof $gameMap === "undefined" || !$gameMap) {
        return -1;
      }

      const interpreter = $gameMap._interpreter;
      const index = Number(interpreter && interpreter._index);

      if (!Number.isInteger(index) || index < 0) {
        return -1;
      }

      return index - 1;
    },

    scrollToCurrentEventEntry() {
      if (this.inspectedEventCurrentIndex < 0) {
        return;
      }

      const rowRef = this.$refs[`eventRow-${this.inspectedEventCurrentIndex}`];
      const rowEl = Array.isArray(rowRef) ? rowRef[0] : rowRef;
      if (!rowEl || typeof rowEl.scrollIntoView !== "function") {
        return;
      }

      rowEl.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    },

    async formatEventListEntries(list: any, anchorIndex: number = -1) {
      if (!Array.isArray(list) || list.length === 0) {
        return [];
      }

      const anchor = Math.max(
        0,
        Number.isInteger(anchorIndex) ? anchorIndex : 0,
      );

      return Promise.all(
        list.map(async (entry, index) => {
          const safeEntry = entry || {};
          const indent = Number.isInteger(safeEntry.indent)
            ? safeEntry.indent
            : 0;
          const code =
            typeof safeEntry.code === "number" ? safeEntry.code : null;
          const codeName =
            code === null ? "unknown" : interpretCodes.interpretCodes(code);
          const paramValue = safeEntry.parameters;
          const paramText = JSON.stringify(paramValue);
          const nearAnchor = Math.abs(index - anchor) <= HIGHLIGHT_RADIUS;
          return {
            index,
            codeText: code === null ? "n/a" : String(code),
            commandName: codeName,
            indentPx: Math.max(0, indent) * 16,
            paramHtml: nearAnchor
              ? await this.highlightParamText(paramText)
              : plainParamHtml(paramText),
          };
        }),
      );
    },

    async highlightParamText(text: string) {
      try {
        const codeToHtml = await loadCodeToHtml();
        return await codeToHtml(text, {
          lang: "json",
          theme: "dark-plus",
        });
      } catch (error: any) {
        // 异常消息可能回显输入片段，直接拼进 v-html 等于开注入口，
        // NW.js 下 XSS 即 RCE，必须先做 HTML 实体转义
        return plainParamHtml((error && error.message) || error);
      }
    },

    openDebugRepl() {
      this.showDebugReplDialog = true;
    },

    closeDebugRepl() {
      this.showDebugReplDialog = false;
    },

    openDebugMenu(): boolean {
      if (typeof Scene_Debug === "undefined" || !Scene_Debug) {
        Alert.warn(t("alerts.debugMenuUnavailable"));
        return false;
      }

      if (!requireGameReady(t("features.openDebugMenu"))) {
        return false;
      }

      try {
        SceneManager.push(Scene_Debug);
        return true;
      } catch (error: any) {
        console.warn("[cheat plugin] 打开调试菜单失败", error);
        Alert.error(t("alerts.debugMenuFailed"), error);
        return false;
      }
    },

    openDevTools(): boolean {
      try {
        if (typeof nw === "object" && nw && nw.Window) {
          nw.Window.get?.().showDevTools();
          return true;
        }

        Alert.warn(t("alerts.devToolsUnavailable"));
      } catch (error: any) {
        console.warn("[cheat plugin] 打开开发者工具失败", error);
        Alert.error(t("alerts.devToolsFailed"), error);
      }

      return false;
    },

    openPopoutWindow(): boolean {
      if (!CheatWindowPopout.open()) {
        return false;
      }

      GeneralCheat.closeCheatModal();
      return true;
    },

    updatePopupEscapeKeyGuard() {
      if (this.showEventInspectDialog || this.showDebugReplDialog) {
        this.enablePopupEscapeKeyGuard();
      } else {
        this.disablePopupEscapeKeyGuard();
      }
    },

    enablePopupEscapeKeyGuard() {
      if (this.popupEscapeKeyGuard) {
        return;
      }

      this.popupEscapeKeyGuard = (event: KeyboardEvent) => {
        if (event.key !== "Escape") {
          return;
        }

        if (!this.showEventInspectDialog && !this.showDebugReplDialog) {
          return;
        }

        if (this.showDebugReplDialog) {
          this.closeDebugRepl();
        }
        if (this.showEventInspectDialog) {
          this.closeEventInspectDialog();
        }

        if (typeof event.stopImmediatePropagation === "function") {
          event.stopImmediatePropagation();
        }
        event.stopPropagation();
        event.preventDefault();
      };

      window.addEventListener("keydown", this.popupEscapeKeyGuard, true);
    },

    disablePopupEscapeKeyGuard() {
      if (!this.popupEscapeKeyGuard) {
        return;
      }

      window.removeEventListener("keydown", this.popupEscapeKeyGuard, true);
      this.popupEscapeKeyGuard = null;
    },

    enableReplGlobalKeyGuard() {
      if (this.replGlobalKeyGuard) {
        return;
      }

      this.replGlobalKeyGuard = (event: KeyboardEvent) => {
        if (!this.showDebugReplDialog) {
          return;
        }

        const target = event.target;
        if (this.isNodeInsideDebugRepl(target)) {
          return;
        }

        if (typeof event.stopImmediatePropagation === "function") {
          event.stopImmediatePropagation();
        }
        event.stopPropagation();
        event.preventDefault();
      };

      window.addEventListener("keydown", this.replGlobalKeyGuard, true);
      window.addEventListener("keyup", this.replGlobalKeyGuard, true);
      window.addEventListener("keypress", this.replGlobalKeyGuard, true);
    },

    disableReplGlobalKeyGuard() {
      if (!this.replGlobalKeyGuard) {
        return;
      }

      window.removeEventListener("keydown", this.replGlobalKeyGuard, true);
      window.removeEventListener("keyup", this.replGlobalKeyGuard, true);
      window.removeEventListener("keypress", this.replGlobalKeyGuard, true);
      this.replGlobalKeyGuard = null;
    },

    isNodeInsideDebugRepl(node: any) {
      const replCardRef = this.$refs.debugReplCard;
      const replRoot =
        replCardRef && replCardRef.$el ? replCardRef.$el : replCardRef;
      if (!replRoot || !node || typeof replRoot.contains !== "function") {
        return false;
      }

      if (replRoot.contains(node)) {
        return true;
      }

      if (typeof node.closest === "function" && node.closest(".v-dialog")) {
        return true;
      }

      return false;
    },

    runRepl() {
      const code = String(this.replInput || "");
      if (!code) {
        this.appendReplOutput("warn", t("general.repl.emptyCode"));
        return;
      }

      this.appendReplOutput("input", code);

      try {
        const result = eval(code);
        this.appendReplOutput("result", this.formatReplValue(result));
      } catch (error: any) {
        const message = error && error.stack ? error.stack : String(error);
        this.appendReplOutput("error", message);
      }
    },

    clearReplOutput() {
      this.replOutputEntries = [];
    },

    appendReplOutput(type: string, content: any) {
      const labelMap: Record<string, string> = {
        input: "IN",
        result: "OUT",
        error: "ERR",
        warn: "WARN",
      };
      const label = labelMap[type] || "LOG";
      this.replOutputEntries.push(`${label}> ${content}`);

      if (this.replOutputEntries.length > 200) {
        this.replOutputEntries = this.replOutputEntries.slice(-200);
      }
    },

    formatReplValue(value: any): string {
      if (value === undefined) {
        return "undefined";
      }
      if (typeof value === "string") {
        return value;
      }
      if (
        typeof value === "number" ||
        typeof value === "boolean" ||
        value === null
      ) {
        return String(value);
      }

      try {
        return JSON.stringify(value, null, 2);
      } catch (error: any) {
        try {
          return String(value);
        } catch (stringError) {
          return "[Unserializable value]";
        }
      }
    },

    onGameSpeedChange() {
      let sceneOption: any = null;
      if (this.applyAllForGameSpeed) {
        sceneOption = GameSpeedCheat.sceneOptions().all;
      } else if (this.applyBattleForGameSpeed) {
        sceneOption = GameSpeedCheat.sceneOptions().battle;
      }

      GameSpeedCheat.setGameSpeed(this.gameSpeed, sceneOption);
      GameSpeedCheat.__writeSettings(this.gameSpeed, sceneOption);
      this.initializeVariables();
    },

    addGameSpeed(amount: number) {
      this.gameSpeed = Math.min(
        Math.max(this.gameSpeed + amount, this.minGameSpeed),
        this.maxGameSpeed,
      );
      this.onGameSpeedChange();
    },

    setGameSpeed(amount: number) {
      this.gameSpeed = amount;
      this.onGameSpeedChange();
    },

    onApplyAllForGameSpeedChange() {
      if (this.applyAllForGameSpeed) {
        this.applyBattleForGameSpeed = false;
      } else {
        this.applyBattleForGameSpeed = true;
      }

      this.onGameSpeedChange();
    },

    onApplyBattleForGameSpeedChange() {
      if (this.applyBattleForGameSpeed) {
        this.applyAllForGameSpeed = false;
      } else {
        this.applyAllForGameSpeed = true;
      }

      this.onGameSpeedChange();
    },

    openVersionLink(e: Event) {
      e.preventDefault();
      if (typeof nw === "object") {
        nw.Shell?.openExternal?.(this.versionUrl);
      } else {
        window.open(this.versionUrl, "_blank");
      }
    },
  },

  computed: {
    localeTitle() {
      const option = this.localeOptions.find(
        (item) => item.value === this.locale,
      );

      return option ? option.title : this.locale;
    },

    replOutputText() {
      return this.replOutputEntries.join("\n");
    },

    versionLabel() {
      const commit = BuildVersion.RPGVERSION || "unknown";
      const semver = BuildVersion.RPGSEMVER;

      return semver
        ? `v${semver} · ${commit} · Vue 3 + Vuetify 4`
        : `Commit ${commit} · Vue 3 + Vuetify 4`;
    },

    versionUrl() {
      return `https://github.com/233lol/RPG-Maker-MV-MZ-Cheat-UI-Plugin-Plus/commit/${BuildVersion.RPGVERSION}`;
    },
  },
});
</script>
