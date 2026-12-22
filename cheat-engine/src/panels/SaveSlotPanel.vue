<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('saveSlots.title')" icon="mdi-content-save-all">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <v-alert v-if="!ready" type="info" variant="tonal" density="compact">
      {{ t("saveSlots.notReady") }}
    </v-alert>

    <v-alert
      v-else-if="!available"
      type="info"
      variant="tonal"
      density="compact"
    >
      {{ t("saveSlots.unavailable") }}
    </v-alert>

    <v-data-table
      v-else
      :no-data-text="t('common.noData')"
      :headers="tableHeaders"
      :items="slots"
      item-value="slot"
      density="compact"
      hide-default-footer
    >
      <template #item.slot="{ item }">
        <div class="d-flex align-center">
          <span class="text-body-small">#{{ item.slot }}</span>
          <v-chip
            v-if="item.isCurrent"
            size="x-small"
            color="success"
            class="ml-1"
          >
            {{ t("saveSlots.current") }}
          </v-chip>
        </div>
      </template>
      <template #item.map="{ item }">
        <span class="text-body-small">{{ item.mapText }}</span>
      </template>
      <template #item.playtime="{ item }">
        <span class="text-body-small">{{ item.playtimeText }}</span>
      </template>
      <template #item.savedAt="{ item }">
        <span class="text-body-small">{{ item.savedAtText }}</span>
      </template>
      <template #item.size="{ item }">
        <span class="text-body-small">{{ item.sizeText }}</span>
      </template>
      <template #item.actions="{ item }">
        <v-btn
          size="x-small"
          variant="tonal"
          color="success"
          :disabled="!item.exists"
          @click="loadSlot(item)"
        >
          {{ t("saveSlots.load") }}
        </v-btn>
        <v-btn
          size="x-small"
          variant="tonal"
          color="warning"
          class="ml-1"
          @click="saveSlot(item)"
        >
          {{ t("saveSlots.save") }}
        </v-btn>
        <v-menu location="bottom end" :attach="'#app'">
          <template #activator="{ props }">
            <v-btn
              v-bind="props"
              icon
              size="x-small"
              variant="text"
              class="ml-1"
              :title="t('saveSlots.moreActions')"
              :aria-label="t('saveSlots.moreActions')"
            >
              <v-icon size="small" aria-hidden="true">mdi-dots-vertical</v-icon>
            </v-btn>
          </template>
          <v-list density="compact" min-width="190">
            <v-list-item :disabled="!item.exists" @click="openCopyDialog(item)">
              <template #prepend>
                <v-icon size="small" color="primary">mdi-content-copy</v-icon>
              </template>
              <v-list-item-title>{{ t("saveSlots.copy") }}</v-list-item-title>
            </v-list-item>
            <v-list-item :disabled="!item.exists" @click="exportSlot(item)">
              <template #prepend>
                <v-icon size="small" color="primary">mdi-export</v-icon>
              </template>
              <v-list-item-title>{{ t("saveSlots.export") }}</v-list-item-title>
            </v-list-item>
            <v-list-item @click="pickSlotImport(item)">
              <template #prepend>
                <v-icon size="small" color="primary">mdi-import</v-icon>
              </template>
              <v-list-item-title>{{ t("saveSlots.import") }}</v-list-item-title>
            </v-list-item>
            <v-divider class="my-1"></v-divider>
            <v-list-item :disabled="!item.exists" @click="deleteSlot(item)">
              <template #prepend>
                <v-icon size="small" color="error">mdi-delete</v-icon>
              </template>
              <v-list-item-title>{{ t("saveSlots.delete") }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
      </template>
    </v-data-table>

    <input
      ref="slotImportInput"
      type="file"
      accept=".json,application/json"
      style="display: none"
      @change="onSlotImportFileChange"
    />

    <v-dialog v-model="copyDialog.show" max-width="440">
      <v-card>
        <v-card-title class="text-title-medium">
          {{ t("saveSlots.copyTitle", { slot: copyDialog.sourceSlot }) }}
        </v-card-title>
        <v-card-text>
          <div class="text-body-small text-medium-emphasis mb-2">
            {{ copyDialog.sourceLabel }}
          </div>
          <v-select
            v-model="copyDialog.targetSlot"
            :items="copyTargetOptions"
            item-title="title"
            item-value="value"
            :label="t('saveSlots.copyTarget')"
            hide-details
          >
          </v-select>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="copyDialog.show = false">{{
            t("common.cancel")
          }}</v-btn>
          <v-btn
            color="primary"
            variant="tonal"
            :disabled="!copyDialog.targetSlot"
            @click="confirmCopySlot"
          >
            {{ t("saveSlots.copy") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import { SceneCheat } from "../js/CheatHelper.js";
import { Alert } from "../js/AlertHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import { isGameReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { SaveBackupCheat } from "../js/SaveBackupHelper.js";
import { downloadText } from "../js/FileTransfer.js";
import { subscribeLocaleChange, t } from "../js/strings.js";

// 部分静态方法由 applyStaticMethods 动态挂载，TS 看不到，面板侧统一走 any 别名。
const BackupCheat: any = SaveBackupCheat;

// 存档槽总览：按槽位展示地图 / 时长 / 存档时间 / 大小，并提供读取与覆盖保存。
// 快照 / 回滚仍由「存档时间机器」面板负责。
interface SaveSlotData {
  ready: boolean;
  available: boolean;
  currentSlot: number;
  slots: any[];
  copyDialog: {
    show: boolean;
    sourceSlot: number;
    sourceLabel: string;
    targetSlot: number | null;
  };
  pendingImportSlot: number;
}

interface SaveSlotPrivate {
  __unsubscribeLocale: (() => void) | null;
  __localeDirty: boolean;
  __panelActive: boolean;
}

export default defineComponent({
  name: "SaveSlotPanel",

  mixins: [gameDataWatcherMixin],

  components: { PanelHeader, RefreshButton },

  data(): SaveSlotData & Partial<SaveSlotPrivate> {
    return {
      ready: false,
      available: false,
      currentSlot: -1,
      slots: [] as any[],
      copyDialog: {
        show: false,
        sourceSlot: 0,
        sourceLabel: "",
        targetSlot: null,
      },
      pendingImportSlot: 0,
    };
  },

  created() {
    this.__panelActive = false;
    this.__localeDirty = false;
    this.initializeVariables();
    // 槽位里的「空槽位 / 无记录 / 无时长记录」是缓存字符串，切语言后需要重建。
    // 面板被 keep-alive 隐藏时只标记脏，等 activated 再读盘。
    this.__unsubscribeLocale = subscribeLocaleChange(() => {
      if (this.__panelActive) {
        this.initializeVariables();
      } else {
        this.__localeDirty = true;
      }
    });
  },

  activated() {
    this.__panelActive = true;

    if (this.__localeDirty) {
      this.__localeDirty = false;
      this.initializeVariables();
    }
  },

  deactivated() {
    this.__panelActive = false;
  },

  beforeUnmount() {
    if (this.__unsubscribeLocale) {
      this.__unsubscribeLocale();
      this.__unsubscribeLocale = null;
    }
  },

  computed: {
    tableHeaders(): any[] {
      return [
        { title: t("saveSlots.slotHeader"), key: "slot", width: 92 },
        { title: t("saveSlots.mapHeader"), key: "map", minWidth: 150 },
        { title: t("saveSlots.playtimeHeader"), key: "playtime" },
        { title: t("saveSlots.savedAtHeader"), key: "savedAt" },
        { title: t("saveSlots.sizeHeader"), key: "size", width: 82 },
        {
          title: t("saveSlots.actionsHeader"),
          key: "actions",
          sortable: false,
          align: "center",
          width: 168,
        },
      ];
    },

    copyTargetOptions(): Array<{ title: string; value: number }> {
      const source = Number(this.copyDialog && this.copyDialog.sourceSlot);

      return (Array.isArray(this.slots) ? this.slots : [])
        .filter((item: any) => Number(item.slot) !== source)
        .map((item: any) => ({
          title: t("saveSlots.slotOption", {
            slot: item.slot,
            state: item.exists
              ? item.mapText || t("saveSlots.noRecord")
              : t("saveSlots.empty"),
          }),
          value: Number(item.slot),
        }));
    },
  },

  methods: {
    t,

    initializeVariables() {
      this.ready = isGameReady();
      this.available = !!BackupCheat.isLocalMode();
      this.currentSlot = -1;
      this.slots = [];

      if (!this.ready || !this.available) {
        return;
      }

      const maxSlots = Math.max(
        0,
        Math.min(999, Math.floor(Number(BackupCheat.maxSavefiles()) || 0)),
      );
      this.currentSlot = Number(BackupCheat.getLoadedSlot()) || -1;

      const rows: any[] = [];

      for (let slot = 1; slot <= maxSlots; slot++) {
        let exists = false;
        let meta: any = null;

        try {
          exists = !!BackupCheat.hasSave(slot);
        } catch (error: any) {
          console.warn("[cheat plugin] 检查存档槽失败", error);
        }

        if (exists) {
          try {
            meta = BackupCheat.parseSaveMeta(slot) || null;
          } catch (error: any) {
            console.warn("[cheat plugin] 读取存档槽元数据失败", error);
          }
        }

        rows.push({
          slot,
          exists,
          isCurrent: slot === this.currentSlot,
          mapText: this.formatMapText(meta, exists),
          playtimeText:
            exists && meta && meta.playtime
              ? meta.playtime
              : exists
                ? t("saveBackup.noPlaytime")
                : "-",
          savedAtText:
            exists && meta && meta.savefileTimeText
              ? meta.savefileTimeText
              : exists
                ? t("saveSlots.noRecord")
                : "-",
          sizeText:
            exists && meta && meta.dataSize
              ? BackupCheat.formatBytes(meta.dataSize)
              : "-",
        });
      }

      this.slots = rows;
    },

    formatMapText(meta: any, exists: any) {
      if (!exists) {
        return t("saveSlots.empty");
      }

      const mapId = Number(meta && meta.mapId) || 0;
      const mapName = String((meta && meta.mapName) || "");

      if (mapId <= 0) {
        return t("saveSlots.noRecord");
      }

      return mapName
        ? `${mapName} (#${mapId})`
        : t("saveBackup.mapWithId", { id: mapId });
    },

    loadSlot(item: any) {
      if (!item || !item.exists) {
        return;
      }

      const slot = Number(item.slot);

      ConfirmDialog.show({
        width: 460,
        message: t("saveSlots.loadConfirm", { slot }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-download",
            label: t("saveSlots.load"),
            color: "green",
            action: () => {
              ConfirmDialog.close();
              this.performLoad(slot);
            },
          },
        ],
      });
    },

    saveSlot(item: any) {
      if (!item) {
        return;
      }

      const slot = Number(item.slot);
      const exists = !!item.exists;

      ConfirmDialog.show({
        width: 460,
        message: exists
          ? t("saveSlots.overwriteConfirm", { slot })
          : t("saveSlots.saveConfirm", { slot }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: exists ? "mdi-content-save" : "mdi-content-save-plus",
            label: t("saveSlots.save"),
            color: exists ? "orange" : "green",
            action: () => {
              ConfirmDialog.close();
              this.performSave(slot);
            },
          },
        ],
      });
    },

    openCopyDialog(item: any) {
      if (!item || !item.exists) {
        return;
      }

      const sourceSlot = Number(item.slot);
      const emptyTarget = (Array.isArray(this.slots) ? this.slots : []).find(
        (row: any) => Number(row.slot) !== sourceSlot && row.exists === false,
      );

      this.copyDialog = {
        show: true,
        sourceSlot,
        sourceLabel: `#${sourceSlot} · ${item.mapText || ""}`,
        targetSlot: emptyTarget
          ? Number(emptyTarget.slot)
          : (this.slots.find((row: any) => Number(row.slot) !== sourceSlot)
              ?.slot ?? null),
      };
    },

    confirmCopySlot() {
      const sourceSlot = Number(this.copyDialog.sourceSlot);
      const targetSlot = Number(this.copyDialog.targetSlot);

      if (!Number.isInteger(sourceSlot) || !Number.isInteger(targetSlot)) {
        return;
      }

      const target = this.slots.find(
        (item: any) => Number(item.slot) === targetSlot,
      );

      ConfirmDialog.show({
        width: 460,
        message:
          target && target.exists
            ? t("saveSlots.copyOverwriteConfirm", {
                source: sourceSlot,
                target: targetSlot,
              })
            : t("saveSlots.copyConfirm", {
                source: sourceSlot,
                target: targetSlot,
              }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-content-copy",
            label: t("saveSlots.copy"),
            color: "primary",
            action: () => {
              ConfirmDialog.close();
              this.performCopySlot(sourceSlot, targetSlot);
            },
          },
        ],
      });
    },

    performCopySlot(sourceSlot: number, targetSlot: number) {
      try {
        BackupCheat.copySaveSlot(sourceSlot, targetSlot);
        this.copyDialog.show = false;
        Alert.success(
          t("saveSlots.copyDone", { source: sourceSlot, target: targetSlot }),
        );
        this.initializeVariables();
      } catch (error: any) {
        Alert.error(
          t("saveSlots.copyFailed", {
            message: String(error && error.message),
          }),
          error,
        );
      }
    },

    exportSlot(item: any) {
      if (!item || !item.exists) {
        return;
      }

      const slot = Number(item.slot);

      try {
        const text = BackupCheat.exportSlotText(slot);
        const stamp = BackupCheat.formatFileTimestamp(Date.now());
        const fileName = `cheat-save-slot-${slot}-${stamp}.json`;
        const ok = downloadText(
          fileName,
          text,
          "application/json;charset=utf-8",
        );

        if (ok) {
          Alert.success(t("saveSlots.exportDone", { file: fileName }));
        } else {
          Alert.warn(t("saveSlots.exportFailed"));
        }
      } catch (error: any) {
        Alert.error(
          t("saveSlots.exportFailedWith", {
            message: String(error && error.message),
          }),
          error,
        );
      }
    },

    pickSlotImport(item: any) {
      if (!item) {
        return;
      }

      this.pendingImportSlot = Number(item.slot) || 0;
      const input = this.$refs.slotImportInput as HTMLInputElement | undefined;

      if (input && typeof input.click === "function") {
        input.value = "";
        input.click();
      }
    },

    onSlotImportFileChange(event: any) {
      const target = event && event.target;
      const file = target && target.files && target.files[0];

      if (!file) {
        return;
      }

      const targetSlot = Number(this.pendingImportSlot) || 0;
      const maxBytes = Number(BackupCheat.getMaxImportBytes()) || 0;

      if (maxBytes > 0 && file.size > maxBytes) {
        Alert.error(
          t("saveBackup.importTooLarge", {
            size: Math.ceil(file.size / 1024 / 1024),
            max: maxBytes / 1024 / 1024,
          }),
        );
        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        const text = String(reader.result ?? "");

        try {
          const parsed = BackupCheat.parseSlotImport(text);
          const info = this.slots.find(
            (row: any) => Number(row.slot) === targetSlot,
          );
          const sourceText =
            parsed.meta && parsed.meta.mapName
              ? `${parsed.meta.mapName}${parsed.meta.mapId ? ` (#${parsed.meta.mapId})` : ""}`
              : t("saveSlots.importUnknownSource");
          const targetExists = !!(info && info.exists);

          ConfirmDialog.show({
            width: 480,
            message: targetExists
              ? t("saveSlots.importOverwriteConfirm", {
                  target: targetSlot,
                  source: sourceText,
                })
              : t("saveSlots.importConfirm", {
                  target: targetSlot,
                  source: sourceText,
                }),
            actions: [
              {
                icon: "mdi-close",
                label: t("common.cancel"),
                color: "white",
                action: ConfirmDialog.close,
              },
              {
                icon: "mdi-import",
                label: t("saveSlots.import"),
                color: targetExists ? "orange" : "green",
                action: () => {
                  ConfirmDialog.close();
                  this.performImportSlot(text, targetSlot);
                },
              },
            ],
          });
        } catch (error: any) {
          Alert.error(
            t("saveSlots.importFailedWith", {
              message: String(error && error.message),
            }),
            error,
          );
        }
      };

      reader.onerror = () => {
        Alert.error(t("saveBackup.fileReadFailed"));
      };

      reader.readAsText(file);
    },

    performImportSlot(text: string, targetSlot: number) {
      try {
        BackupCheat.importSaveSlot(text, targetSlot);
        Alert.success(t("saveSlots.importDone", { slot: targetSlot }));
        this.initializeVariables();
      } catch (error: any) {
        Alert.error(
          t("saveSlots.importFailedWith", {
            message: String(error && error.message),
          }),
          error,
        );
      }
    },

    deleteSlot(item: any) {
      if (!item || !item.exists) {
        return;
      }

      const slot = Number(item.slot);

      ConfirmDialog.show({
        width: 480,
        message: t("saveSlots.deleteConfirm", { slot }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-delete",
            label: t("common.delete"),
            color: "red",
            action: () => {
              ConfirmDialog.close();
              this.performDeleteSlot(slot);
            },
          },
        ],
      });
    },

    performDeleteSlot(slot: number) {
      try {
        BackupCheat.deleteSaveSlot(slot);
        const loaded = Number(BackupCheat.getLoadedSlot()) === slot;

        if (loaded) {
          Alert.warn(t("saveSlots.deleteDoneLoaded", { slot }));
        } else {
          Alert.success(t("saveSlots.deleteDone", { slot }));
        }

        this.initializeVariables();
      } catch (error: any) {
        Alert.error(
          t("saveSlots.deleteFailedWith", {
            message: String(error && error.message),
          }),
          error,
        );
      }
    },

    async performLoad(slot: any) {
      try {
        await SceneCheat.quickLoad(slot);
      } finally {
        this.initializeVariables();
      }
    },

    async performSave(slot: any) {
      try {
        await SceneCheat.quickSave(slot);
      } finally {
        this.initializeVariables();
      }
    },
  },
});
</script>
