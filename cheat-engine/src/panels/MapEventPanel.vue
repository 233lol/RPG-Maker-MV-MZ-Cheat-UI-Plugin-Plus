<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.mapEvent')" icon="mdi-map-search">
      <template #actions>
        <v-btn
          v-if="popoutSupported"
          icon
          size="small"
          variant="text"
          :title="t('general.popout')"
          :aria-label="t('general.popout')"
          @click="openPopout"
        >
          <v-icon size="small">mdi-open-in-new</v-icon>
        </v-btn>
        <refresh-button variant="text" @click="initializeMapDisplay">
        </refresh-button>
      </template>
    </panel-header>

    <v-row class="mb-2 pa-0">
      <v-col cols="12">
        <div class="cheat-toolbar cheat-toolbar--flush">
          <v-select
            v-model="viewMode"
            :items="viewModeItems"
            item-title="title"
            item-value="value"
            :label="t('mapEvent.viewMode')"
            hide-details
            class="map-event__view-mode"
          >
          </v-select>
          <v-select
            v-model="canvasSize"
            :items="canvasSizeItems"
            :label="t('mapEvent.mapSize')"
            hide-details
            class="map-event__canvas-size"
          >
          </v-select>
          <template v-if="viewMode === 'realistic'">
            <v-btn
              icon
              size="small"
              variant="text"
              :title="t('mapEvent.zoomOut')"
              :aria-label="t('mapEvent.zoomOut')"
              @click="zoomMap(1 / 1.15)"
            >
              <v-icon size="small">mdi-magnify-minus</v-icon>
            </v-btn>
            <v-btn
              icon
              size="small"
              variant="text"
              :title="t('mapEvent.zoomIn')"
              :aria-label="t('mapEvent.zoomIn')"
              @click="zoomMap(1.15)"
            >
              <v-icon size="small">mdi-magnify-plus</v-icon>
            </v-btn>
            <v-btn
              icon
              size="small"
              variant="text"
              :title="t('mapEvent.fit')"
              :aria-label="t('mapEvent.fit')"
              @click="fitMap"
            >
              <v-icon size="small">mdi-fit-to-page-outline</v-icon>
            </v-btn>
            <v-btn
              icon
              size="small"
              variant="text"
              :color="followPlayer ? 'primary' : undefined"
              :title="t('mapEvent.follow')"
              :aria-label="t('mapEvent.follow')"
              @click="toggleFollow"
            >
              <v-icon size="small">mdi-crosshairs-gps</v-icon>
            </v-btn>
            <v-menu location="bottom">
              <template #activator="{ props }">
                <v-btn
                  v-bind="props"
                  icon
                  size="small"
                  variant="text"
                  :title="t('mapEvent.layers')"
                  :aria-label="t('mapEvent.layers')"
                >
                  <v-icon size="small">mdi-layers-outline</v-icon>
                </v-btn>
              </template>
              <v-list density="compact">
                <v-list-item v-for="item in layerItems" :key="item.key">
                  <v-checkbox
                    :model-value="mapLayers[item.key]"
                    :label="t(item.labelKey)"
                    density="compact"
                    hide-details
                    @update:model-value="onLayerToggle(item.key, $event)"
                  >
                  </v-checkbox>
                </v-list-item>
                <v-divider></v-divider>
                <v-list-item>
                  <v-select
                    :model-value="mapLayers.markerScale"
                    :items="markerScaleItems"
                    :label="t('mapEvent.markerScale')"
                    density="compact"
                    hide-details
                    @update:model-value="onMarkerScaleChange"
                  >
                  </v-select>
                </v-list-item>
              </v-list>
            </v-menu>
            <search-field
              v-model="mapSearch"
              :label="t('mapEvent.searchMarkers')"
              class="map-event__search"
              clearable
            >
            </search-field>
            <v-select
              v-if="markerOptions.length"
              :model-value="selectedMarker ? selectedMarker.id : null"
              :items="markerOptions"
              item-title="title"
              item-value="value"
              :label="t('mapEvent.markerJump')"
              hide-details
              class="map-event__marker-jump"
              @update:model-value="focusMarker"
            >
            </v-select>
          </template>
        </div>
      </v-col>
    </v-row>

    <v-row class="mb-0 pa-0">
      <v-col cols="12">
        <div ref="mapCanvasHost" class="map-event__canvas-host">
          <canvas
            ref="mapCanvas"
            :width="canvasWidth"
            :height="canvasHeight"
            :style="canvasStyle"
            @click="onCanvasClick"
            @dblclick="onCanvasDoubleClick"
            @wheel="onMapWheel"
            @pointerdown="onMapPointerDown"
            @pointermove="onMapPointerMove"
            @pointerup="onMapPointerUp"
            @pointerleave="onMapPointerUp"
            @pointercancel="onMapPointerCancel"
          >
          </canvas>
        </div>
      </v-col>
    </v-row>

    <v-card
      v-if="viewMode === 'realistic' && selectedMarker"
      variant="tonal"
      class="panel-section mt-2 mb-2"
    >
      <div class="d-flex align-center flex-wrap ga-2 pa-2">
        <v-icon size="small" color="primary">{{
          eventKindIcon(selectedMarker.kind)
        }}</v-icon>
        <span class="text-body-medium">{{ selectedMarkerTitle }}</span>
        <v-chip size="x-small" variant="tonal">
          {{ selectedMarkerKindLabel }}
        </v-chip>
        <span
          v-if="selectedMarker.eventId"
          class="text-caption text-medium-emphasis"
        >
          #{{ selectedMarker.eventId }}
        </span>
        <span class="text-caption text-medium-emphasis">
          {{ selectedMarkerCoords }}
        </span>
        <span class="text-caption text-medium-emphasis">
          {{ t("mapEvent.selectedHint") }}
        </span>
        <v-spacer></v-spacer>
        <v-btn
          v-if="selectedMarker.eventId"
          size="small"
          variant="tonal"
          color="primary"
          prepend-icon="mdi-text-box-search-outline"
          @click="openMarkerEventEditor"
        >
          {{ t("mapEvent.openEventEditor") }}
        </v-btn>
        <v-btn
          v-if="selectedMarkerActorId > 0"
          size="small"
          variant="tonal"
          prepend-icon="mdi-account-edit-outline"
          @click="openSelectedActor"
        >
          {{ t("mapEvent.openActor") }}
        </v-btn>
        <v-btn
          v-else-if="markerCanPickActor"
          size="small"
          variant="tonal"
          prepend-icon="mdi-account-search-outline"
          @click="openActorPicker"
        >
          {{ t("mapEvent.chooseActor") }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          prepend-icon="mdi-content-copy"
          @click="copySelectedMarkerCoords"
        >
          {{ t("mapEvent.copyCoords") }}
        </v-btn>
        <v-btn size="small" color="primary" @click="teleportSelectedMarker">
          {{ t("mapEvent.teleportHere") }}
        </v-btn>
      </div>
    </v-card>

    <v-dialog v-model="actorPickerOpen" max-width="560" scrollable>
      <v-card>
        <v-card-title>{{ t("mapEvent.actorPickerTitle") }}</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="actorPickerSearch"
            :label="t('mapEvent.actorPickerSearch')"
            hide-details
            clearable
            autofocus
            class="mb-2"
            @keydown.stop
          >
          </v-text-field>
          <v-list density="compact" class="map-event__actor-list">
            <v-list-item
              v-for="row in actorPickerRows"
              :key="row.id"
              @click="openActorFromPicker(row.id)"
            >
              <v-list-item-title>
                {{ row.name }}
                <span class="text-caption text-medium-emphasis"
                  >#{{ row.id }}</span
                >
              </v-list-item-title>
              <v-list-item-subtitle>
                {{
                  row.inParty
                    ? t("mapEvent.actorInParty")
                    : t("mapEvent.actorNotInParty")
                }}
              </v-list-item-subtitle>
            </v-list-item>
          </v-list>
          <empty-hint
            v-if="actorPickerRows.length === 0"
            :text="t('mapEvent.actorPickerEmpty')"
            icon="mdi-account-off-outline"
          ></empty-hint>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="actorPickerOpen = false">
            {{ t("common.close") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-card variant="tonal" class="panel-section mb-2">
      <div class="d-flex align-center flex-wrap ga-3 pa-2">
        <v-checkbox
          v-model="minimap.enabled"
          :label="t('mapEvent.minimapEnabled')"
          density="compact"
          hide-details
          class="map-event__minimap-switch"
          @update:model-value="onMinimapChange('enabled', $event)"
        >
        </v-checkbox>
        <v-select
          v-model="minimap.corner"
          :items="minimapCornerItems"
          item-title="title"
          item-value="value"
          :label="t('mapEvent.minimapCornerLabel')"
          hide-details
          class="map-event__minimap-field map-event__minimap-corner"
          @update:model-value="onMinimapChange('corner', $event)"
        >
        </v-select>
        <v-checkbox
          v-model="minimap.moveMode"
          :label="t('mapEvent.minimapMoveMode')"
          density="compact"
          hide-details
          class="map-event__minimap-switch"
          @update:model-value="onMinimapChange('moveMode', $event)"
        >
        </v-checkbox>
        <v-btn
          v-if="minimap.x != null && minimap.y != null"
          size="x-small"
          variant="text"
          @click="resetMinimapPosition"
        >
          {{ t("mapEvent.minimapResetPosition") }}
        </v-btn>
        <v-text-field
          v-model.number="minimap.width"
          type="number"
          min="160"
          max="480"
          :label="t('mapEvent.minimapWidth')"
          hide-details
          class="map-event__minimap-number"
          @keydown.stop
          @change="saveMinimap({ width: minimap.width })"
        >
        </v-text-field>
        <v-text-field
          v-model.number="minimap.height"
          type="number"
          min="120"
          max="360"
          :label="t('mapEvent.minimapHeight')"
          hide-details
          class="map-event__minimap-number"
          @keydown.stop
          @change="saveMinimap({ height: minimap.height })"
        >
        </v-text-field>
        <v-select
          v-model="minimap.mode"
          :items="minimapModeItems"
          item-title="title"
          item-value="value"
          :label="t('mapEvent.minimapMode')"
          hide-details
          class="map-event__minimap-field"
          @update:model-value="onMinimapChange('mode', $event)"
        >
        </v-select>
        <v-checkbox
          v-model="minimap.showMarkers"
          :label="t('mapEvent.minimapMarkers')"
          density="compact"
          hide-details
          class="map-event__minimap-switch"
          @update:model-value="onMinimapChange('showMarkers', $event)"
        >
        </v-checkbox>
        <v-slider
          v-model.number="minimap.opacity"
          :min="0.2"
          :max="1"
          :step="0.05"
          :label="t('mapEvent.minimapOpacity')"
          density="compact"
          hide-details
          class="map-event__minimap-opacity"
          @end="saveMinimap({ opacity: minimap.opacity })"
        >
        </v-slider>
      </div>
    </v-card>

    <v-row v-if="viewMode === 'radar'" class="mb-0 pa-0">
      <v-col cols="12">
        <div class="text-body-small">
          <v-chip size="x-small" color="grey">{{
            t("mapEvent.walkable")
          }}</v-chip>
          <v-chip size="x-small" color="grey-darken-3" class="ml-2">{{
            t("mapEvent.blocked")
          }}</v-chip>
          <v-chip size="x-small" color="red" class="ml-2">{{
            t("mapEvent.player")
          }}</v-chip>
          <v-chip size="x-small" color="yellow" class="ml-2 text-black">{{
            t("mapEvent.event")
          }}</v-chip>
          <v-chip size="x-small" color="white" class="ml-2 text-black">{{
            t("mapEvent.border")
          }}</v-chip>
          <v-chip size="x-small" color="orange" class="ml-2">{{
            t("mapEvent.enemy")
          }}</v-chip>
          <v-chip size="x-small" color="blue" class="ml-2">{{
            t("mapEvent.treasure")
          }}</v-chip>
        </div>
      </v-col>
    </v-row>

    <div class="cheat-toolbar cheat-toolbar--flush mb-1">
      <v-checkbox
        v-if="viewMode === 'radar'"
        v-model="limitedView"
        :label="t('mapEvent.limitedView')"
        color="primary"
        hide-details
      >
      </v-checkbox>
      <v-text-field
        v-model="currentMapId"
        :label="t('mapEvent.currentMapId')"
        readonly
        hide-details
        style="max-width: 168px"
      >
      </v-text-field>
      <v-text-field
        v-model="readInterval"
        :label="t('mapEvent.readInterval')"
        hide-details
        style="max-width: 168px"
        @change="onReadIntervalChange"
        @keydown.stop
      >
      </v-text-field>
      <v-spacer></v-spacer>
      <v-btn
        size="small"
        color="primary"
        variant="tonal"
        prepend-icon="mdi-wrench"
        @click="openEventTools"
      >
        {{ t("mapEvent.eventTools") }}
      </v-btn>
    </div>
    <div class="text-body-small text-medium-emphasis mb-2">
      {{ t("mapEvent.eventToolsHint") }}
    </div>

    <v-dialog v-model="eventTools.show" max-width="1040">
      <v-card @keydown.stop @keyup.stop @keypress.stop>
        <v-card-title class="d-flex align-center flex-wrap ga-2">
          <v-icon size="small">mdi-map-search</v-icon>
          <span class="text-title-medium">{{
            t("mapEvent.eventToolsTitle")
          }}</span>
          <v-chip size="x-small" variant="tonal">
            {{ t("mapEvent.eventCount", { count: filteredEventRows.length }) }}
          </v-chip>
          <v-spacer></v-spacer>
          <v-btn
            icon
            size="small"
            variant="text"
            @click="eventTools.show = false"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text class="map-event__browser">
          <v-row dense>
            <v-col cols="12" md="5">
              <search-field
                v-model="eventTools.search"
                :label="t('mapEvent.browserSearch')"
                clearable
                class="mb-2"
              >
              </search-field>
              <v-row dense>
                <v-col cols="6">
                  <v-select
                    v-model="eventTools.kindFilter"
                    :items="eventKindOptions"
                    :label="t('mapEvent.browserKind')"
                    hide-details
                    density="compact"
                  >
                  </v-select>
                </v-col>
                <v-col cols="6">
                  <v-select
                    v-model="eventTools.stateFilter"
                    :items="eventStateOptions"
                    :label="t('mapEvent.browserState')"
                    hide-details
                    density="compact"
                  >
                  </v-select>
                </v-col>
                <v-col cols="12">
                  <v-select
                    v-model="eventTools.sort"
                    :items="eventSortOptions"
                    :label="t('mapEvent.browserSort')"
                    hide-details
                    density="compact"
                  >
                  </v-select>
                </v-col>
              </v-row>

              <v-list
                density="compact"
                class="map-event__event-list mt-2 hide-scrollbar"
              >
                <v-list-item
                  v-for="row in filteredEventRows"
                  :key="row.id"
                  :active="
                    Number(row.id) === Number(eventTools.selectedEventId)
                  "
                  @click="selectEventRow(row)"
                >
                  <template #prepend>
                    <v-icon
                      size="small"
                      :color="row.erased ? 'grey' : eventStateColor(row)"
                      >{{ eventKindIcon(row.kind) }}</v-icon
                    >
                  </template>
                  <v-list-item-title class="d-flex align-center flex-wrap ga-2">
                    <span class="text-truncate">{{ row.name }}</span>
                    <span class="text-caption text-medium-emphasis"
                      >#{{ row.id }}</span
                    >
                  </v-list-item-title>
                  <v-list-item-subtitle>
                    {{ row.tileX }}, {{ row.tileY }} ·
                    {{ eventDistanceLabel(row) }} ·
                    {{ eventPageLabel(row) }}
                  </v-list-item-subtitle>
                  <template #append>
                    <v-chip
                      size="x-small"
                      variant="tonal"
                      :color="eventStateColor(row)"
                    >
                      {{ eventStateLabel(row) }}
                    </v-chip>
                  </template>
                </v-list-item>
              </v-list>
              <empty-hint
                v-if="filteredEventRows.length === 0"
                :text="t('mapEvent.eventListEmpty')"
                icon="mdi-map-marker-off-outline"
              >
              </empty-hint>
            </v-col>

            <v-col cols="12" md="7">
              <template v-if="selectedEventRow">
                <div class="d-flex align-center flex-wrap ga-2 mb-1">
                  <v-icon :color="eventStateColor(selectedEventRow)">
                    {{ eventKindIcon(selectedEventRow.kind) }}
                  </v-icon>
                  <span class="text-title-medium">{{
                    selectedEventRow.name
                  }}</span>
                  <v-chip size="x-small" variant="tonal"
                    >#{{ selectedEventRow.id }}</v-chip
                  >
                  <v-chip size="x-small" variant="tonal">
                    {{ eventKindLabel(selectedEventRow.kind) }}
                  </v-chip>
                  <v-chip
                    size="x-small"
                    variant="tonal"
                    :color="eventStateColor(selectedEventRow)"
                  >
                    {{ eventStateLabel(selectedEventRow) }}
                  </v-chip>
                </div>
                <div class="text-body-small text-medium-emphasis mb-2">
                  {{ selectedEventRow.tileX }}, {{ selectedEventRow.tileY }} ·
                  {{ eventDistanceLabel(selectedEventRow) }} ·
                  {{ eventPageLabel(selectedEventRow) }}
                </div>

                <div class="d-flex flex-wrap align-center ga-2 mb-2">
                  <v-chip size="x-small" variant="tonal" color="primary">
                    {{
                      t("mapEvent.viewingPage", {
                        page: selectedPageIndex + 1,
                        total: selectedEventPages.length,
                      })
                    }}
                  </v-chip>
                  <v-chip
                    v-if="selectedEventRow.predictedPageIndex > 0"
                    size="x-small"
                    variant="tonal"
                    :color="
                      selectedEventRow.predictedPageIndex ===
                      selectedEventRow.pageIndex
                        ? 'success'
                        : 'warning'
                    "
                  >
                    {{
                      t("mapEvent.predictedPage", {
                        page: selectedEventRow.predictedPageIndex,
                      })
                    }}
                  </v-chip>
                  <v-btn
                    icon
                    size="x-small"
                    variant="text"
                    :title="t('mapEvent.previousPage')"
                    :aria-label="t('mapEvent.previousPage')"
                    :disabled="selectedPageIndex <= 0"
                    @click="previousSelectedPage"
                  >
                    <v-icon size="small">mdi-chevron-left</v-icon>
                  </v-btn>
                  <v-btn
                    icon
                    size="x-small"
                    variant="text"
                    :title="t('mapEvent.nextPage')"
                    :aria-label="t('mapEvent.nextPage')"
                    :disabled="
                      selectedPageIndex >= selectedEventPages.length - 1
                    "
                    @click="nextSelectedPage"
                  >
                    <v-icon size="small">mdi-chevron-right</v-icon>
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    prepend-icon="mdi-eye-check-outline"
                    :disabled="!eventTools.selectedEventId"
                    @click="forceSelectedEventPage"
                  >
                    {{ t("mapEvent.showThisPage") }}
                  </v-btn>
                  <v-checkbox
                    :model-value="!!selectedEventRow.through"
                    density="compact"
                    hide-details
                    :label="t('mapEvent.through')"
                    :disabled="!eventTools.selectedEventId"
                    @update:model-value="toggleSelectedEventThrough"
                  >
                  </v-checkbox>
                </div>

                <div class="d-flex flex-wrap ga-2 mb-2">
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    prepend-icon="mdi-crosshairs-gps"
                    @click="focusSelectedEventOnMap"
                  >
                    {{ t("mapEvent.locateOnMap") }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    prepend-icon="mdi-map-marker-radius"
                    @click="teleportToSelectedEvent"
                  >
                    {{ t("mapEvent.teleportToEvent") }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    prepend-icon="mdi-content-copy"
                    @click="copySelectedEventCoords"
                  >
                    {{ t("mapEvent.copyCoords") }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    prepend-icon="mdi-transit-connection-variant"
                    @click="openSelectedEventInAnalyzer"
                  >
                    {{ t("mapEvent.openAnalyzer") }}
                  </v-btn>
                </div>

                <v-row dense>
                  <v-col cols="12" sm="6">
                    <div class="map-event__detail-row">
                      <span class="text-medium-emphasis">{{
                        t("mapEvent.triggerTitle")
                      }}</span>
                      <span>{{
                        eventTriggerLabel(selectedEventRow.trigger)
                      }}</span>
                    </div>
                    <div class="map-event__detail-row">
                      <span class="text-medium-emphasis">{{
                        t("mapEvent.priorityTitle")
                      }}</span>
                      <span>{{
                        eventPriorityLabel(selectedEventRow.priority)
                      }}</span>
                    </div>
                    <div class="map-event__detail-row">
                      <span class="text-medium-emphasis">{{
                        t("mapEvent.moveTypeTitle")
                      }}</span>
                      <span>{{
                        eventMoveTypeLabel(selectedEventRow.moveType)
                      }}</span>
                    </div>
                    <div class="map-event__detail-row">
                      <span class="text-medium-emphasis">{{
                        t("mapEvent.characterTitle")
                      }}</span>
                      <span>{{ selectedEventRow.characterName || "—" }}</span>
                    </div>
                    <div class="map-event__detail-row">
                      <span class="text-medium-emphasis">{{
                        t("mapEvent.commandCount")
                      }}</span>
                      <span>{{ selectedEventRow.commandCount }}</span>
                    </div>
                  </v-col>
                  <v-col cols="12" sm="6">
                    <div class="map-event__detail-label">
                      {{ t("mapEvent.noteTitle") }}
                    </div>
                    <div class="text-body-small map-event__note">
                      {{ selectedEventRow.note || "—" }}
                    </div>
                    <div class="map-event__detail-label mt-2">
                      {{ t("mapEvent.previewTitle") }}
                    </div>
                    <div class="text-body-small map-event__preview">
                      {{ selectedEventRow.preview || t("mapEvent.noPreview") }}
                    </div>
                  </v-col>
                </v-row>

                <v-divider class="my-3"></v-divider>

                <div class="font-weight-bold">
                  {{ t("mapEvent.conditionTitle") }}
                </div>
                <div
                  v-if="selectedEventRow.conditions.length > 0"
                  class="d-flex flex-wrap ga-2 mt-1"
                >
                  <v-chip
                    v-for="(condition, index) in selectedEventRow.conditions"
                    :key="index"
                    size="small"
                    variant="tonal"
                    :color="conditionColor(condition)"
                  >
                    <v-icon start size="x-small">{{
                      conditionIcon(condition)
                    }}</v-icon>
                    <template v-if="condition.kind === 'switch'">
                      {{
                        t("mapEvent.conditionSwitch", {
                          id: condition.id,
                          value: eventBoolLabel(condition.value),
                        })
                      }}
                    </template>
                    <template v-else-if="condition.kind === 'variable'">
                      {{ conditionVariableText(condition) }}
                    </template>
                    <template v-else-if="condition.kind === 'selfSwitch'">
                      {{
                        t("mapEvent.conditionSelfSwitch", {
                          key: condition.key,
                          value: eventBoolLabel(condition.value),
                        })
                      }}
                    </template>
                    <template v-else-if="condition.kind === 'item'">
                      {{
                        t("mapEvent.conditionItem", {
                          id: condition.id,
                          value: conditionStatusLabel(condition),
                        })
                      }}
                    </template>
                    <template v-else>
                      {{
                        t("mapEvent.conditionActor", {
                          id: condition.id,
                          value: conditionStatusLabel(condition),
                        })
                      }}
                    </template>
                  </v-chip>
                </div>
                <div v-else class="text-body-small text-medium-emphasis mt-1">
                  {{ t("mapEvent.conditionNone") }}
                </div>

                <v-divider class="my-3"></v-divider>

                <div class="d-flex align-center flex-wrap ga-2">
                  <div class="font-weight-bold">
                    {{ t("mapEvent.contents") }}
                  </div>
                  <span class="text-caption text-medium-emphasis">
                    {{
                      t("mapEvent.contentsPage", {
                        page: selectedPageIndex + 1,
                        total: selectedEventPages.length,
                      })
                    }}
                  </span>
                </div>
                <div
                  v-if="selectedPageCommandRows.length > 0"
                  class="mt-1"
                  style="max-height: 220px; overflow: auto"
                >
                  <div
                    v-for="row in selectedPageCommandRows"
                    :key="row.id"
                    class="d-flex align-center text-body-small"
                    :style="{ paddingLeft: row.depth * 14 + 'px' }"
                  >
                    <v-icon size="x-small" class="mr-1">{{ row.icon }}</v-icon>
                    <span>{{ row.label }}</span>
                  </div>
                </div>
                <div v-else class="text-body-small text-medium-emphasis mt-1">
                  {{ t("mapEvent.contentsEmpty") }}
                </div>

                <v-divider class="my-3"></v-divider>

                <div class="font-weight-bold">
                  {{ t("mapEvent.selfSwitches") }}
                </div>
                <div class="d-flex flex-wrap align-center ga-3 mt-1">
                  <v-checkbox
                    v-for="key in selfSwitchKeys"
                    :key="key"
                    v-model="eventTools.selfSwitches[key]"
                    :label="key"
                    :disabled="!eventTools.selectedEventId"
                    color="primary"
                    density="compact"
                    hide-details
                    @update:model-value="
                      (value) => onSelfSwitchChange(key, value)
                    "
                  >
                  </v-checkbox>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    :disabled="!eventTools.selectedEventId"
                    @click="setAllSelfSwitches(true)"
                  >
                    {{ t("mapEvent.selfSwitchAllOn") }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    :disabled="!eventTools.selectedEventId"
                    @click="setAllSelfSwitches(false)"
                  >
                    {{ t("mapEvent.selfSwitchAllOff") }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="text"
                    :disabled="!eventTools.selectedEventId"
                    prepend-icon="mdi-refresh"
                    @click="refreshEventPage"
                  >
                    {{ t("mapEvent.refreshPage") }}
                  </v-btn>
                </div>

                <div class="d-flex flex-wrap align-center ga-2 mt-2">
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    :color="
                      getSelectedInspectorRow()?.erased ? 'success' : 'error'
                    "
                    :prepend-icon="
                      getSelectedInspectorRow()?.erased
                        ? 'mdi-restore'
                        : 'mdi-delete-outline'
                    "
                    :disabled="!eventTools.selectedEventId"
                    @click="confirmEraseSelectedEvent"
                  >
                    {{
                      getSelectedInspectorRow()?.erased
                        ? t("mapEvent.restore")
                        : t("mapEvent.erase")
                    }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="tonal"
                    prepend-icon="mdi-cursor-move"
                    :color="pendingMoveEventId ? 'warning' : undefined"
                    :disabled="!eventTools.selectedEventId"
                    @click="beginMoveSelectedEvent"
                  >
                    {{ t("mapEvent.moveEvent") }}
                  </v-btn>
                  <v-btn
                    size="x-small"
                    variant="text"
                    prepend-icon="mdi-map-marker-radius-outline"
                    :disabled="!eventTools.selectedEventId"
                    @click="movePlayerNearSelectedEvent"
                  >
                    {{ t("mapEvent.moveNear") }}
                  </v-btn>
                  <span
                    v-if="pendingMoveEventId"
                    class="text-caption text-warning"
                  >
                    {{ t("mapEvent.movePending") }}
                    <v-btn
                      size="x-small"
                      variant="text"
                      @click="cancelMoveSelectedEvent"
                    >
                      {{ t("common.cancel") }}
                    </v-btn>
                  </span>
                </div>

                <v-divider class="my-3"></v-divider>

                <div class="font-weight-bold">
                  {{ t("mapEvent.commonEvents") }}
                </div>
                <v-autocomplete
                  v-model="eventTools.commonEventId"
                  :items="commonEventOptions"
                  item-title="title"
                  item-value="id"
                  :label="t('mapEvent.selectCommonEvent')"
                  hide-details
                  clearable
                  class="mt-2"
                  @keydown.stop
                >
                </v-autocomplete>
                <div class="d-flex align-center mt-2">
                  <v-btn
                    size="small"
                    color="primary"
                    prepend-icon="mdi-play"
                    :disabled="!eventTools.commonEventId"
                    @click="confirmRunCommonEvent"
                  >
                    {{ t("mapEvent.runCommonEvent") }}
                  </v-btn>
                  <span class="text-body-small text-medium-emphasis ml-3">
                    {{ t("mapEvent.commonEventHint") }}
                  </span>
                </div>
              </template>
              <empty-hint
                v-else
                :text="t('mapEvent.selectEvent')"
                icon="mdi-cursor-default-click-outline"
              >
              </empty-hint>
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-btn variant="text" @click="reloadEventTools">
            {{ t("mapEvent.refresh") }}
          </v-btn>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="eventTools.show = false">
            {{ t("common.close") }}
          </v-btn>
          <v-btn
            color="warning"
            :disabled="!eventTools.selectedEventId"
            @click="confirmTriggerSelectedEvent"
          >
            {{ t("mapEvent.triggerEvent") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import SearchField from "../components/SearchField.vue";
import PanelHeader from "../components/PanelHeader.vue";
import RefreshButton from "../components/RefreshButton.vue";
import EmptyHint from "../components/EmptyHint.vue";
import { MapEventClassifier } from "../js/map-event/classifier.js";
import {
  SELF_SWITCH_KEYS,
  buildCommonEventOptions,
  buildEventOptions,
} from "../js/map-event/tools.js";
import { mapEventToolsMethods } from "../js/map-event/tools-actions.js";
import {
  filterEventInspectorRows,
  sortEventInspectorRows,
} from "../js/map-event/inspector.js";
import {
  buildCommandTreeRows,
  type CommandTreeRow,
} from "../js/event-analyzer/CommandTree.js";
import type {
  EventConditionInfo,
  EventInspectorRow,
  EventKindFilter,
  EventSortMode,
  EventStateFilter,
} from "../js/map-event/inspector.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import * as MapWindowPopout from "../js/MapWindowPopout.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { t } from "../js/strings.js";
import type { TranslationKey } from "../js/strings.js";
import { KeyValueStorage } from "../js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../js/SettingsPath.js";
import { mapEventCanvasMethods } from "../js/map-event/canvas.js";
import { baseUnit, cameraOrigin, clampCamera } from "../js/map/MapGeometry.js";
import { readMapLayers, subscribeMapLayers } from "../js/map/MapLayers.js";
import type { MapLayers } from "../js/map/MapLayers.js";
import {
  MINIMAP_CORNERS,
  readMinimapSettings,
  subscribeMinimap,
} from "../js/map/MinimapSettings.js";
const SETTINGS_FILE = "map-event.json";

let settingsStorage: any = null;

function getSharedSettingsStorage() {
  if (!settingsStorage) {
    settingsStorage = new KeyValueStorage(getCheatSettingsPath(SETTINGS_FILE));
  }

  return settingsStorage;
}

// 设置文件可能被旧版本 / 手动编辑损坏，读取后统一收敛类型，
// 避免非法 viewMode 让两个视图分支都不渲染、字符串 "false" 被当成 true。
function loadMapEventSetting(
  storage: any,
  key: string,
  defaultValue: any,
): any {
  try {
    const saved = storage.getItem(key);

    if (saved === null || saved === undefined) {
      return defaultValue;
    }

    const parsed = JSON.parse(saved);
    return parsed === undefined ? defaultValue : parsed;
  } catch (error: any) {
    console.warn("Failed to load setting:", key, error);
    return defaultValue;
  }
}

function saveMapEventSetting(storage: any, key: string, value: any): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error: any) {
    console.warn("Failed to save setting:", key, error);
  }
}

function normalizeBooleanSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeViewMode(value: unknown): "realistic" | "radar" {
  return value === "radar" ? "radar" : "realistic";
}

function normalizeEventKindFilter(value: unknown): EventKindFilter {
  const kind = String(value || "");

  return ["npc", "enemy", "treasure", "event"].includes(kind)
    ? (kind as EventKindFilter)
    : "all";
}

function normalizeEventStateFilter(value: unknown): EventStateFilter {
  const state = String(value || "");

  return ["active", "inactive", "erased"].includes(state)
    ? (state as EventStateFilter)
    : "all";
}

function normalizeEventSort(value: unknown): EventSortMode {
  const sort = String(value || "");

  return ["distance", "name"].includes(sort) ? (sort as EventSortMode) : "id";
}

function normalizeReadIntervalValue(value: unknown): number {
  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isFinite(parsed)) {
    return 500;
  }

  return Math.min(1000, Math.max(100, parsed));
}

// 0 表示沿用旧版的自动尺寸；正数限制在可用的像素范围内。
function normalizeCanvasSize(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }

  return Math.min(1200, Math.max(300, parsed));
}

export default defineComponent({
  name: "MapEventPanel",

  components: {
    PanelHeader,
    RefreshButton,
    SearchField,
    EmptyHint,
  },

  data(this: any) {
    return {
      limitedView: normalizeBooleanSetting(
        this.loadSetting("mapEventPanel_limitedView", true),
        true,
      ), // 25x25 view when true, full map when false
      clickToTeleportEnabled: normalizeBooleanSetting(
        this.loadSetting("mapEventPanel_clickToTeleport", true),
        true,
      ), // Toggle for click-to-teleport functionality
      viewMode: normalizeViewMode(
        this.loadSetting("mapEventPanel_viewMode", "realistic"),
      ),
      mapLayers: readMapLayers(),
      mapSearch: "",
      selectedMarker: null as any,
      pendingMoveEventId: 0,
      actorPickerOpen: false,
      actorPickerSearch: "",
      followPlayer: true,
      mapDragging: false,
      realisticUnit: 24,
      realisticCamera: { x: 0, y: 0 },
      minimap: readMinimapSettings(),
      currentMapId: 0,
      canvasWidth: 550,
      canvasHeight: 550,
      canvasSize: normalizeCanvasSize(
        this.loadSetting("mapEventPanel_canvasSize", 0),
      ),
      cellSize: 14, // Size of each grid cell in pixels (dynamic for full view)
      baseCellSize: 14, // Original cellSize for limited view mode

      mapData: null as any,
      renderedView: null as any, // 最近一次绘制使用的视口（点击传送按它换算坐标）
      mapEvents: [] as any[],
      regularEvents: [] as any[], // Filtered events list excluding enemies and treasure boxes
      playerPosition: { x: 0, y: 0 },
      enemies: [] as any[], // Track enemy positions and movement
      treasureBoxes: [] as any[], // Track treasure box positions

      // Map rendering properties
      maxViewSize: 25, // For 25x25 limited view

      // Track last known map ID to detect map changes
      lastKnownMapId: 0,

      // Visibility and runtime control
      isCanvasVisible: false, // whether the canvas is currently visible in viewport
      visibilityObserver: null as any, // IntersectionObserver instance (if any)
      needsRedraw: true, // dirty flag: only redraw canvas when game state changed
      renderIntervalId: null as any, // id returned from setInterval for periodic updates
      // Interval in ms for reading game data
      readInterval: this.normalizeReadInterval(
        this.loadSetting("mapEventPanel_readInterval", 500),
      ),

      // 事件工具：独立开关、公共事件、手动触发当前事件
      selfSwitchKeys: SELF_SWITCH_KEYS,
      eventTools: {
        show: false,
        selectedEventId: 0,
        selectionPinned: false,
        // 浏览器里正在查看的页（0 起）；与运行时 _pageIndex 分开，便于预览 / 强制切页。
        pageIndex: 0,
        selfSwitches: { A: false, B: false, C: false, D: false },
        commonEventId: null as any,
        search: "",
        kindFilter: normalizeEventKindFilter(
          this.loadSetting("mapEventPanel_browserKind", "all"),
        ),
        stateFilter: normalizeEventStateFilter(
          this.loadSetting("mapEventPanel_browserState", "all"),
        ),
        sort: normalizeEventSort(
          this.loadSetting("mapEventPanel_browserSort", "id"),
        ),
        rows: [] as EventInspectorRow[],
      },
    };
  },

  created() {
    this.__panelActive = true;
    this.initializeMapDisplay();
    // 另一个窗口改了图层 / 小地图设置时同步本面板。
    this.__unsubscribeMapLayers = subscribeMapLayers((layers) => {
      this.mapLayers = layers;
      this.needsRedraw = true;
    });
    this.__unsubscribeMinimap = subscribeMinimap((settings) => {
      this.minimap = settings;
    });
  },

  mounted() {
    this.$nextTick(() => {
      // $nextTick 可能在快速切走之后才执行，先确认面板仍然可见。
      if (this.__panelActive === false) {
        return;
      }

      // Start observing canvas visibility and do an initial render only if visible
      this.setupCanvasResizeObserver();
      this.setupCanvasVisibilityObserver();
      if (this.isCanvasVisible) this.renderMap();
    });
  },

  activated() {
    // keep-alive 切回：恢复轮询和可见性监听，并立即按当前地图状态重绘。
    this.__panelActive = true;
    this.startRenderLoop();
    this.$nextTick(() => {
      if (this.__panelActive === false) {
        return;
      }

      this.setupCanvasResizeObserver();
      this.setupCanvasVisibilityObserver();
      if (this.isCanvasVisible) this.renderMap();
    });
  },

  deactivated() {
    // 面板被缓存隐藏时必须停掉定时器和 scroll/resize 监听，避免后台空转。
    this.__panelActive = false;
    this.stopRenderLoop();
    this.teardownCanvasResizeObserver();
    this.teardownCanvasVisibilityObserver();
  },

  watch: {
    limitedView(newValue) {
      this.saveSetting("mapEventPanel_limitedView", newValue);
      this.updateCanvasSize();
      this.$nextTick(() => {
        if (this.isCanvasVisible) this.renderMap();
      });
    },

    clickToTeleportEnabled(newValue) {
      this.saveSetting("mapEventPanel_clickToTeleport", newValue);
    },

    viewMode(newValue) {
      this.saveSetting("mapEventPanel_viewMode", newValue);
      this.updateCanvasSize();
      this.updateRealisticUnit(true);
      this.needsRedraw = true;
      this.$nextTick(() => {
        if (this.isCanvasVisible) this.renderMap();
      });
    },

    canvasSize(newValue) {
      const size = normalizeCanvasSize(newValue);

      if (size !== newValue) {
        this.canvasSize = size;
        return;
      }

      this.saveSetting("mapEventPanel_canvasSize", size);
      this.updateCanvasSize();
      this.updateRealisticUnit(true);
      this.needsRedraw = true;
      this.$nextTick(() => {
        if (this.isCanvasVisible) this.renderMap();
      });
    },

    "eventTools.show"(visible) {
      if (!visible) {
        return;
      }

      this.refreshEventRows();

      // openEventTools 已经做过初始化；这里只在没有选中项（或地图变了、
      // 旧选中项已不存在）时补一次，避免把地图标记带来的选择覆盖成面向事件。
      const selectedId = Number(this.eventTools.selectedEventId);
      const exists = this.eventTools.rows.some(
        (row: EventInspectorRow) => Number(row.id) === selectedId,
      );

      if (!selectedId || !exists) {
        this.initializeEventTools();
      }
    },

    "eventTools.kindFilter"(value) {
      this.saveSetting(
        "mapEventPanel_browserKind",
        normalizeEventKindFilter(value),
      );
    },

    "eventTools.stateFilter"(value) {
      this.saveSetting(
        "mapEventPanel_browserState",
        normalizeEventStateFilter(value),
      );
    },

    "eventTools.sort"(value) {
      this.saveSetting("mapEventPanel_browserSort", normalizeEventSort(value));
    },
  },

  beforeUnmount() {
    this.__panelActive = false;
    this.stopRenderLoop();
    this.teardownCanvasResizeObserver();
    this.teardownCanvasVisibilityObserver();

    if (this.__unsubscribeMapLayers) {
      this.__unsubscribeMapLayers();
      this.__unsubscribeMapLayers = null;
    }

    if (this.__unsubscribeMinimap) {
      this.__unsubscribeMinimap();
      this.__unsubscribeMinimap = null;
    }
  },

  computed: {
    displayMapWidth() {
      if (!this.mapData) return 0;
      return this.limitedView
        ? Math.min(this.maxViewSize, this.mapData.width)
        : this.mapData.width;
    },

    displayMapHeight() {
      if (!this.mapData) return 0;
      return this.limitedView
        ? Math.min(this.maxViewSize, this.mapData.height)
        : this.mapData.height;
    },

    canvasStyle() {
      // 只有「真实视图 + 自动尺寸」由面板计算成可用区域大小，才用 100% 宽度；
      // 手动选择的像素尺寸 / 雷达视图保持画布原始像素尺寸，避免被 CSS 拉伸，
      // 让「地图大小」选项真正生效。
      const autoFill =
        this.viewMode === "realistic" && !(Number(this.canvasSize) > 0);
      const width = autoFill
        ? "100%"
        : `${Math.max(1, Math.round(Number(this.canvasWidth) || 1))}px`;

      return {
        display: "block",
        width,
        height: "auto",
        margin: autoFill ? "0" : "0 auto",
        border: "1px solid rgba(var(--v-theme-on-surface), 0.25)",
        borderRadius: "8px",
        backgroundColor: "#000",
        cursor:
          this.viewMode === "realistic"
            ? this.mapDragging
              ? "grabbing"
              : "grab"
            : this.clickToTeleportEnabled
              ? "pointer"
              : "default",
        touchAction: this.viewMode === "realistic" ? "none" : "auto",
        maxWidth: "100%",
      };
    },

    realisticView() {
      if (!this.mapData) {
        return null;
      }

      const width = Math.max(1, Number(this.canvasWidth) || 1);
      const height = Math.max(1, Number(this.canvasHeight) || 1);
      const mapWidth = Math.max(1, Number(this.mapData.width) || 1);
      const mapHeight = Math.max(1, Number(this.mapData.height) || 1);
      const fallback = baseUnit(mapWidth, mapHeight, width, height);
      const unit =
        Number.isFinite(this.realisticUnit) && this.realisticUnit > 0
          ? this.realisticUnit
          : fallback;
      const camera = this.followPlayer
        ? {
            x: this.playerPosition.x + 0.5,
            y: this.playerPosition.y + 0.5,
          }
        : this.realisticCamera;
      const clamped = clampCamera(
        camera,
        mapWidth,
        mapHeight,
        unit,
        width,
        height,
      );
      const origin = cameraOrigin(clamped, unit, width, height);

      return {
        width,
        height,
        unit,
        ox: origin.ox,
        oy: origin.oy,
        mapWidth,
        mapHeight,
        markerScale: Number(this.mapLayers.markerScale) || 1,
        camera: clamped,
      };
    },

    markerRows() {
      return this.collectMarkerRows();
    },

    markerOptions() {
      return this.collectMarkerRows().map((marker: any) => ({
        title:
          marker.name +
          " · " +
          t(`mapEvent.markerKind.${marker.kind}` as TranslationKey) +
          " (" +
          (marker.eventId || marker.actorId || marker.x + "," + marker.y) +
          ")",
        value: marker.id,
      }));
    },

    layerItems(): Array<{ key: keyof MapLayers; labelKey: TranslationKey }> {
      const layers = [
        ["background", "background"],
        ["grid", "grid"],
        ["shadows", "shadows"],
        ["upperTiles", "upperTiles"],
        ["npcs", "npcs"],
        ["enemies", "enemies"],
        ["treasures", "treasures"],
        ["events", "events"],
        ["player", "player"],
        ["labels", "labels"],
        ["sprites", "sprites"],
        ["savedPoints", "savedPoints"],
        ["blockedCells", "blockedCells"],
      ] as const;

      return layers.map(([key, label]) => ({
        key,
        labelKey: `mapEvent.layer.${label}`,
      }));
    },

    markerScaleItems() {
      return [0.75, 1, 1.25, 1.5].map((value) => ({
        title: `${Math.round(value * 100)}%`,
        value,
      }));
    },

    minimapCornerItems() {
      return MINIMAP_CORNERS.map((value) => ({
        title: t(`mapEvent.minimapCorner.${value}`),
        value,
      }));
    },

    viewModeItems() {
      return [
        { title: t("mapEvent.viewRealistic"), value: "realistic" },
        { title: t("mapEvent.viewRadar"), value: "radar" },
      ];
    },

    canvasSizeItems() {
      return [
        { title: t("mapEvent.mapSizeAuto"), value: 0 },
        ...[400, 500, 600, 750, 900, 1000].map((size) => ({
          title: `${size}px`,
          value: size,
        })),
      ];
    },

    popoutSupported() {
      // 地图窗口里不再嵌套打开第二个地图窗口。
      return (
        !(typeof window !== "undefined" && window.__CHEAT_MAP_WINDOW__) &&
        MapWindowPopout.isMapWindowSupported()
      );
    },

    minimapModeItems() {
      return [
        { title: t("mapEvent.minimapModeFollow"), value: "follow" },
        { title: t("mapEvent.minimapModeFull"), value: "full" },
      ];
    },

    selectedMarkerTitle() {
      if (!this.selectedMarker) {
        return "";
      }

      if (this.selectedMarker.name) {
        return this.selectedMarker.name;
      }

      return t("mapEvent.selectedTile", {
        x: this.selectedMarker.x,
        y: this.selectedMarker.y,
      });
    },

    selectedMarkerKindLabel() {
      const kind = String(
        (this.selectedMarker && this.selectedMarker.kind) || "",
      );
      return kind ? t(`mapEvent.markerKind.${kind}` as TranslationKey) : "";
    },

    selectedMarkerCoords() {
      const marker = this.selectedMarker;

      if (!marker) {
        return "";
      }

      return `${Math.floor(Number(marker.x) || 0)}, ${Math.floor(
        Number(marker.y) || 0,
      )}`;
    },

    selectedMarkerActorId(): number {
      const id = Number(this.selectedMarker && this.selectedMarker.actorId);

      return Number.isInteger(id) && id > 0 ? id : 0;
    },

    markerCanPickActor(): boolean {
      if (!this.selectedMarker) {
        return false;
      }

      return ["npc", "enemy", "event"].includes(this.selectedMarker.kind);
    },

    actorPickerRows() {
      const actors =
        typeof $dataActors !== "undefined" && Array.isArray($dataActors)
          ? $dataActors
          : [];
      const partyIds = new Set<number>();

      try {
        for (const member of $gameParty.members()) {
          partyIds.add(Number(member.actorId()));
        }
      } catch (error: any) {
        // 游戏未就绪时按非队伍角色处理
      }

      const words = String(this.actorPickerSearch || "")
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

      return actors
        .filter((actor: any) => actor && Number(actor.id) > 0)
        .map((actor: any) => ({
          id: Number(actor.id),
          name: String(actor.name || `#${actor.id}`),
          inParty: partyIds.has(Number(actor.id)),
        }))
        .filter((row) =>
          words.every((word) =>
            `${row.name} ${row.id}`.toLowerCase().includes(word),
          ),
        );
    },

    eventOptions() {
      return buildEventOptions(this.mapEvents);
    },

    selectedEventOption() {
      const id = Number(this.eventTools && this.eventTools.selectedEventId);

      return this.eventOptions.find((option: any) => option.id === id) || null;
    },

    commonEventOptions() {
      const data =
        typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : [];

      return buildCommonEventOptions(data);
    },

    filteredEventRows(): EventInspectorRow[] {
      const rows = Array.isArray(this.eventTools.rows)
        ? this.eventTools.rows
        : [];

      return sortEventInspectorRows(
        filterEventInspectorRows(rows, {
          search: this.eventTools.search,
          kind: this.eventTools.kindFilter,
          state: this.eventTools.stateFilter,
        }),
        this.eventTools.sort,
      );
    },

    selectedEventRow(): EventInspectorRow | null {
      const id = Number(this.eventTools.selectedEventId);

      if (!id) {
        return null;
      }

      const byId = (
        this as unknown as {
          __eventRowsById?: Map<number, EventInspectorRow> | null;
        }
      ).__eventRowsById;

      if (byId && byId.size === (this.eventTools.rows || []).length) {
        const row = byId.get(id);

        if (row) {
          return row;
        }
      }

      return (
        (this.eventTools.rows || []).find(
          (row: EventInspectorRow) => Number(row.id) === id,
        ) || null
      );
    },

    selectedEventPages(): any[] {
      return this.getSelectedDataPages();
    },

    selectedPageIndex(): number {
      return this.getSelectedPageIndex();
    },

    selectedPageCommandRows(): CommandTreeRow[] {
      const page = this.selectedEventPages[this.selectedPageIndex];

      if (!page || !Array.isArray(page.list)) {
        return [];
      }

      const commonEvents =
        typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : null;
      const troops = typeof $dataTroops !== "undefined" ? $dataTroops : null;
      const db = {
        getCommonEvent(id: number) {
          return (commonEvents && commonEvents[id]) || null;
        },
        getBattleTroop(id: number) {
          return (troops && troops[id]) || null;
        },
      };

      return buildCommandTreeRows(
        page.list,
        db,
        typeof $dataSystem !== "undefined" ? $dataSystem : null,
      );
    },

    eventKindOptions() {
      return [
        { title: t("mapEvent.kindAll"), value: "all" },
        { title: t("mapEvent.markerKind.npc"), value: "npc" },
        { title: t("mapEvent.markerKind.enemy"), value: "enemy" },
        { title: t("mapEvent.markerKind.treasure"), value: "treasure" },
        { title: t("mapEvent.markerKind.event"), value: "event" },
      ];
    },

    eventStateOptions() {
      return [
        { title: t("mapEvent.stateAll"), value: "all" },
        { title: t("mapEvent.stateActive"), value: "active" },
        { title: t("mapEvent.stateInactive"), value: "inactive" },
        { title: t("mapEvent.stateErased"), value: "erased" },
      ];
    },

    eventSortOptions() {
      return [
        { title: t("mapEvent.sortId"), value: "id" },
        { title: t("mapEvent.sortDistance"), value: "distance" },
        { title: t("mapEvent.sortName"), value: "name" },
      ];
    },
  },

  methods: {
    ...mapEventCanvasMethods,
    ...mapEventToolsMethods,
    t,

    eventKindIcon(kind: string): string {
      if (kind === "enemy") {
        return "mdi-sword-cross";
      }

      if (kind === "treasure") {
        return "mdi-treasure-chest";
      }

      if (kind === "npc" || kind === "actor") {
        return "mdi-account";
      }

      if (kind === "saved") {
        return "mdi-bookmark";
      }

      return "mdi-map-marker";
    },

    eventKindLabel(kind: string): string {
      return t(`mapEvent.markerKind.${kind}` as TranslationKey);
    },

    eventStateLabel(row: EventInspectorRow): string {
      if (row.erased) {
        return t("mapEvent.stateErased");
      }

      return row.active
        ? t("mapEvent.stateActive")
        : t("mapEvent.stateInactive");
    },

    eventStateColor(row: EventInspectorRow): string {
      if (row.erased) {
        return "error";
      }

      return row.active ? "success" : "grey";
    },

    eventPageLabel(row: EventInspectorRow): string {
      if (!row.active) {
        return t("mapEvent.noActivePage");
      }

      const predicted = Number(row.predictedPageIndex) || 0;

      if (predicted > 0 && predicted !== row.pageIndex) {
        return t("mapEvent.pageInfoPredicted", {
          page: row.pageIndex,
          total: row.pageCount,
          predicted,
        });
      }

      return t("mapEvent.pageInfo", {
        page: row.pageIndex,
        total: row.pageCount,
      });
    },

    eventDistanceLabel(row: EventInspectorRow): string {
      if (row.distance === null) {
        return t("mapEvent.distanceUnknown");
      }

      return t("mapEvent.distance", { distance: row.distance });
    },

    eventTriggerLabel(trigger: number): string {
      const labels: Record<number, TranslationKey> = {
        0: "mapEvent.triggerAction",
        1: "mapEvent.triggerPlayerTouch",
        2: "mapEvent.triggerEventTouch",
        3: "mapEvent.triggerAutorun",
        4: "mapEvent.triggerParallel",
      };

      const key = labels[Number(trigger)];

      return key ? t(key) : t("mapEvent.triggerUnknown");
    },

    eventPriorityLabel(priority: number): string {
      const labels: Record<number, TranslationKey> = {
        0: "mapEvent.priorityBelow",
        1: "mapEvent.prioritySame",
        2: "mapEvent.priorityAbove",
      };

      const key = labels[Number(priority)];

      return key ? t(key) : t("mapEvent.priorityUnknown");
    },

    eventMoveTypeLabel(moveType: number): string {
      const labels: Record<number, TranslationKey> = {
        0: "mapEvent.moveTypeFixed",
        1: "mapEvent.moveTypeRandom",
        2: "mapEvent.moveTypeApproach",
        3: "mapEvent.moveTypeCustom",
      };

      const key = labels[Number(moveType)];

      return key ? t(key) : t("mapEvent.moveTypeUnknown");
    },

    eventBoolLabel(value: boolean | number | null): string {
      if (value === null) {
        return t("mapEvent.conditionUnknown");
      }

      return value ? t("mapEvent.valueOn") : t("mapEvent.valueOff");
    },

    conditionVariableText(condition: EventConditionInfo): string {
      const value =
        condition.value === null || condition.value === undefined
          ? "—"
          : String(condition.value);
      const expected =
        condition.expected === null || condition.expected === undefined
          ? "—"
          : String(condition.expected);

      return t("mapEvent.conditionVariable", {
        id: condition.id,
        value,
        expected,
      });
    },

    conditionStatusLabel(condition: EventConditionInfo): string {
      if (condition.met === true) {
        return t("mapEvent.conditionMet");
      }

      if (condition.met === false) {
        return t("mapEvent.conditionUnmet");
      }

      return t("mapEvent.conditionUnknown");
    },

    conditionColor(condition: EventConditionInfo): string {
      if (condition.met === true) {
        return "success";
      }

      if (condition.met === false) {
        return "error";
      }

      return "grey";
    },

    conditionIcon(condition: EventConditionInfo): string {
      if (condition.met === true) {
        return "mdi-check-circle";
      }

      if (condition.met === false) {
        return "mdi-close-circle";
      }

      return "mdi-help-circle";
    },

    isActorInParty(actorId: number): boolean {
      const id = Number(actorId);

      if (!Number.isInteger(id) || id <= 0) {
        return false;
      }

      try {
        return $gameParty
          .members()
          .some((member: any) => Number(member.actorId()) === id);
      } catch (error: any) {
        return false;
      }
    },

    openSelectedActor() {
      this.openActorById(this.selectedMarkerActorId);
    },

    openActorPicker() {
      this.actorPickerSearch = "";
      this.actorPickerOpen = true;
    },

    openActorFromPicker(actorId: number) {
      this.actorPickerOpen = false;
      this.openActorById(actorId);
    },

    // 打开「角色」面板。该面板遍历数据库里的全部角色，非队伍角色也能编辑，
    // 不再需要退化成只读档案。
    openActorById(actorId: number) {
      const id = Number(actorId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      const dataActors =
        typeof $dataActors !== "undefined" ? $dataActors : null;

      if (!dataActors || !dataActors[id]) {
        return;
      }

      GeneralCheat.openCheatModal("actor-setting-panel", {
        initialActorId: id,
      });
    },

    // 设置读写统一走 KeyValueStorage（<游戏目录>/cheat-settings/map-event.json）。
    // NW.js 下所有游戏共用一个用户目录，localStorage 会跨游戏串设置。
    getSettingsStorage() {
      return getSharedSettingsStorage();
    },

    loadSetting(key: any, defaultValue: any) {
      try {
        return loadMapEventSetting(
          this.getSettingsStorage(),
          key,
          defaultValue,
        );
      } catch (error: any) {
        console.warn("Failed to load setting:", key, error);
        return defaultValue;
      }
    },

    saveSetting(key: any, value: any) {
      try {
        saveMapEventSetting(this.getSettingsStorage(), key, value);
      } catch (error: any) {
        console.warn("Failed to save setting:", key, error);
      }
    },

    // ---------- 事件工具：独立开关 / 公共事件 / 触发事件 ----------

    initializeMapDisplay() {
      // 地图数据是异步加载的（刚读档 / 传送时 $dataMap 还是 null）。
      // 只有数据真正可用时才记录 mapId，否则下个周期不会再重试。
      if (this.updateCurrentMapData()) {
        this.lastKnownMapId = this.currentMapId;
      }
      this.updatePlayerPosition();
      this.updateMapEvents(); // Now handles all event classification in one pass
      this.startRenderLoop();
    },

    startRenderLoop() {
      this.stopRenderLoop();

      if (this.__panelActive === false) {
        return;
      }

      // Update every readInterval to reflect real-time changes
      // store interval id so we can clear it when component is hidden / destroyed
      this.renderIntervalId = setInterval(() => {
        this.checkForMapChange();
        this.updatePlayerPosition();
        this.updateEnemyPositions();

        // 浏览器打开时同步事件位置 / 当前页 / 页面条件；关闭后不再扫描。
        if (this.eventTools.show) {
          this.refreshEventRows();
        }

        if (this.isCanvasVisible && this.needsRedraw) {
          this.renderMap();
          this.needsRedraw = false;
        }
      }, this.normalizeReadInterval(this.readInterval));
    },

    stopRenderLoop() {
      try {
        if (this.renderIntervalId) {
          clearInterval(this.renderIntervalId);
          this.renderIntervalId = null;
        }
      } catch (e) {
        // 定时器已失效（例如窗口正在关闭）时忽略，不影响卸载流程
        this.renderIntervalId = null;
      }
    },

    // 设置文件里的值可能是旧版本 / 手改 / 空串，直接进 setInterval
    // 会变成 0ms 忙循环，必须先按界面允许的范围收敛。
    normalizeReadInterval(value: any) {
      return normalizeReadIntervalValue(value);
    },

    onReadIntervalChange() {
      const valid = this.normalizeReadInterval(this.readInterval);

      if (valid !== this.readInterval) {
        this.readInterval = valid;
      }
      this.saveSetting("mapEventPanel_readInterval", valid);
      this.startRenderLoop();
    },

    openPopout() {
      // 打开只有地图的独立窗口；成功后收起游戏内作弊菜单，方便边看地图边操作。
      if (MapWindowPopout.open()) {
        GeneralCheat.closeCheatModal();
      }
    },

    // $gameMap 在游戏对象创建前是 undefined（例如自动恢复上次面板时）。
    // 返回 0 表示「当前没有地图」，调用方按无数据处理即可。
    getCurrentMapId() {
      try {
        if (typeof $gameMap === "undefined" || !$gameMap) {
          return 0;
        }

        const mapId = Number($gameMap.mapId());
        return Number.isFinite(mapId) && mapId > 0 ? mapId : 0;
      } catch (error: any) {
        return 0;
      }
    },

    // $dataMap 在地图异步加载期间是 null（传送 / 读档 / 新游戏起始的一瞬间）。
    // Vue 3.5 的 markRaw(null) 会直接抛 TypeError，所以先判断数据是否真的可用。
    isMapDataReady(dataMap: any) {
      return (
        !!dataMap &&
        typeof dataMap === "object" &&
        Number.isFinite(dataMap.width) &&
        Number.isFinite(dataMap.height)
      );
    },

    updateCurrentMapData() {
      try {
        this.currentMapId = this.getCurrentMapId();

        const dataMap = typeof $dataMap === "undefined" ? null : $dataMap;

        // mapId 为 0 表示还没进入地图（标题画面）；此时 $dataMap 可能仍是
        // 上一张地图的残留数据，不能拿来画。
        if (this.currentMapId <= 0 || !this.isMapDataReady(dataMap)) {
          this.clearMapData();
          return false;
        }

        const mapChanged = this.mapData !== dataMap;

        if (mapChanged) {
          this.mapData = markRaw(dataMap);
          this.needsRedraw = true;
        }

        // 先按当前窗口 / 面板宽度确定画布尺寸，再按新尺寸计算缩放。
        this.updateCanvasSize();

        if (mapChanged) {
          try {
            const player =
              typeof $gamePlayer !== "undefined" ? $gamePlayer : null;
            this.realisticCamera = player
              ? { x: Number(player.x) + 0.5, y: Number(player.y) + 0.5 }
              : { x: dataMap.width / 2, y: dataMap.height / 2 };
          } catch (error: any) {
            this.realisticCamera = {
              x: dataMap.width / 2,
              y: dataMap.height / 2,
            };
          }

          this.updateRealisticUnit(true);
        }

        return true;
      } catch (error: any) {
        console.warn("Could not get current map data:", error);
        this.clearMapData();
        return false;
      }
    },

    // 没有可用地图数据时清空面板，避免继续画上一张地图。
    clearMapData() {
      this.mapData = null;
      this.mapEvents = [];
      this.regularEvents = [];
      this.enemies = [];
      this.treasureBoxes = [];
      this.renderedView = null;
      this.needsRedraw = true;
      this.clearCanvas();
    },

    clearCanvas() {
      const canvas = this.$refs.mapCanvas;
      if (!canvas) return;

      try {
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      } catch (error: any) {
        // ignore
      }
    },

    // 自动尺寸下，画布可用的宽 / 高：宽度取面板实际宽度，高度取视口剩余空间。
    measureCanvasArea() {
      let width = 0;
      let height = 0;
      let top = 0;

      try {
        const host = this.$refs && this.$refs.mapCanvasHost;

        if (host) {
          if (
            typeof host.getBoundingClientRect === "function" &&
            typeof window !== "undefined"
          ) {
            const rect = host.getBoundingClientRect();
            width = Number(rect && rect.width) || 0;
            top = Number(rect && rect.top) || 0;
          }

          if (width <= 0) {
            width = Number(host.clientWidth) || 0;
          }
        }

        if (typeof window !== "undefined" && window) {
          // 面板可能已滚动到视口上方：此时仍按整个视口高度计算，避免画布无限拉高。
          height = Number(window.innerHeight) - Math.max(0, top) - 24;
        }
      } catch (error: any) {
        // 沙箱 / 单测环境没有布局信息时使用默认尺寸。
      }

      const fallback = 600;

      return {
        width: Math.min(
          1200,
          Math.max(240, Math.round(width > 0 ? width : fallback)),
        ),
        height: Math.min(
          1200,
          Math.max(240, Math.round(height > 0 ? height : fallback)),
        ),
      };
    },

    updateCanvasSize() {
      if (!this.mapData) return;

      const mapWidth = Math.max(1, Number(this.mapData.width) || 1);
      const mapHeight = Math.max(1, Number(this.mapData.height) || 1);
      const customSize = normalizeCanvasSize(this.canvasSize);

      if (customSize > 0) {
        // 用户选了固定尺寸：保持旧版的「方形画布」语义。
        if (this.limitedView) {
          this.cellSize = Math.max(
            1,
            Math.floor(customSize / this.maxViewSize),
          );
          this.canvasWidth = this.cellSize * this.maxViewSize;
          this.canvasHeight = this.canvasWidth;
        } else {
          const scaleX = customSize / mapWidth;
          const scaleY = customSize / mapHeight;
          const dynamicCellSize = Math.max(
            1,
            Math.floor(Math.min(scaleX, scaleY)),
          );

          this.cellSize = dynamicCellSize;
          this.canvasWidth = mapWidth * this.cellSize;
          this.canvasHeight = mapHeight * this.cellSize;
        }

        return;
      }

      const area = this.measureCanvasArea();

      if (this.viewMode === "realistic") {
        // 真实视图铺满可用区域：地图按 cover 比例放大，画面外的部分
        // 通过拖动 / 跟随玩家查看。
        this.canvasWidth = area.width;
        this.canvasHeight = area.height;
        return;
      }

      if (this.limitedView) {
        // 雷达限制视图：保持 25x25 画面，格子随可用区域放大。
        const side = Math.min(area.width, area.height);

        this.cellSize = Math.max(
          4,
          Math.floor(side / this.maxViewSize) || this.baseCellSize,
        );
        this.canvasWidth = this.cellSize * this.maxViewSize;
        this.canvasHeight = this.canvasWidth;
        return;
      }

      // 雷达全图视图：整张地图缩放后放进可用区域。
      const dynamicCellSize = Math.max(
        1,
        Math.floor(Math.min(area.width / mapWidth, area.height / mapHeight)),
      );

      this.cellSize = dynamicCellSize;
      this.canvasWidth = mapWidth * this.cellSize;
      this.canvasHeight = mapHeight * this.cellSize;
    },

    // 面板 / 窗口尺寸变化时重新计算画布。真实视图保持格子大小跟随可用空间；
    // 用户手动缩放后不再覆盖其缩放级别。
    setupCanvasResizeObserver() {
      this.teardownCanvasResizeObserver();

      const host = this.$refs && this.$refs.mapCanvasHost;

      if (!host) {
        return;
      }

      const refresh = () => {
        const previousWidth = this.canvasWidth;
        const previousHeight = this.canvasHeight;

        this.updateCanvasSize();

        if (
          this.canvasWidth === previousWidth &&
          this.canvasHeight === previousHeight
        ) {
          return;
        }

        this.updateRealisticUnit();
        this.needsRedraw = true;

        if (this.isCanvasVisible) {
          this.renderMap();
        }
      };

      if (typeof ResizeObserver !== "undefined") {
        try {
          this.canvasResizeObserver = new ResizeObserver(refresh);
          this.canvasResizeObserver.observe(host);
        } catch (error: any) {
          this.canvasResizeObserver = null;
        }
      }

      if (typeof window !== "undefined" && window.addEventListener) {
        this.__canvasWindowResize = refresh;
        window.addEventListener("resize", this.__canvasWindowResize);
      }

      refresh();
    },

    teardownCanvasResizeObserver() {
      try {
        if (
          this.canvasResizeObserver &&
          typeof this.canvasResizeObserver.disconnect === "function"
        ) {
          this.canvasResizeObserver.disconnect();
        }
      } catch (error: any) {
        // ignore
      }

      this.canvasResizeObserver = null;

      if (
        this.__canvasWindowResize &&
        typeof window !== "undefined" &&
        window.removeEventListener
      ) {
        window.removeEventListener("resize", this.__canvasWindowResize);
      }

      this.__canvasWindowResize = null;
    },

    // Visibility observer setup: use IntersectionObserver when available,
    // otherwise fall back to listening to window scroll/resize and checking
    // bounding rect intersection.
    teardownCanvasVisibilityObserver() {
      try {
        if (
          this.visibilityObserver &&
          typeof this.visibilityObserver.disconnect === "function"
        ) {
          this.visibilityObserver.disconnect();
        }
      } catch (e) {
        // ignore
      }

      this.visibilityObserver = null;
    },

    setupCanvasVisibilityObserver() {
      // activated 可能重复触发（首次挂载 + keep-alive 激活），先断开旧的，
      // 避免 scroll / resize 监听和 IntersectionObserver 越挂越多。
      this.teardownCanvasVisibilityObserver();

      if (this.__panelActive === false) {
        return;
      }

      const canvas = this.$refs.mapCanvas;
      if (!canvas) return;

      // If IntersectionObserver is available, prefer it (efficient)
      if (typeof IntersectionObserver !== "undefined") {
        try {
          this.visibilityObserver = new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                this.setCanvasVisible(
                  entry.isIntersecting && entry.intersectionRatio > 0,
                );
              }
            },
            { root: null, threshold: 0.01 },
          );

          this.visibilityObserver.observe(canvas);
          return;
        } catch (e) {
          // fall through to fallback
        }
      }

      // Fallback: recalculate visibility on scroll/resize at low frequency
      const checkVisibility = () => {
        const rect = canvas.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth;
        const vh = window.innerHeight || document.documentElement.clientHeight;

        const isVisible =
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.right >= 0 &&
          rect.left <= vw &&
          rect.top <= vh;

        this.setCanvasVisible(isVisible);
      };

      // Throttle fallback checks
      let timeout: any = null;
      const throttledCheck = () => {
        if (timeout) return;
        timeout = setTimeout(() => {
          timeout = null;
          checkVisibility();
        }, 200);
      };

      window.addEventListener("scroll", throttledCheck, true);
      window.addEventListener("resize", throttledCheck);

      // store observer-like object so beforeUnmount can cleanup listeners
      this.visibilityObserver = {
        disconnect() {
          window.removeEventListener("scroll", throttledCheck, true);
          window.removeEventListener("resize", throttledCheck);

          // 组件卸载时取消尚未执行的节流回调，避免访问已销毁的 canvas
          if (timeout) {
            clearTimeout(timeout);
            timeout = null;
          }
        },
      };

      // initial check
      checkVisibility();
    },

    setCanvasVisible(visible: any) {
      if (this.isCanvasVisible === visible) return;
      this.isCanvasVisible = visible;
      if (visible) {
        this.needsRedraw = true;
        this.$nextTick(() => {
          if (this.mapData) this.renderMap();
        });
      }
    },

    updatePlayerPosition() {
      try {
        if ($gamePlayer) {
          const newX = $gamePlayer.x;
          const newY = $gamePlayer.y;
          if (
            newX !== this.playerPosition.x ||
            newY !== this.playerPosition.y
          ) {
            this.playerPosition = { x: newX, y: newY };
            this.needsRedraw = true;
          }
        }
      } catch (error: any) {
        console.warn("Could not get player position:", error);
      }
    },

    updateMapEvents() {
      try {
        const mapEvents: any[] = [];
        const enemies: any[] = [];
        const treasureBoxes: any[] = [];
        const regularEvents: any[] = [];

        if (!this.mapData || !this.mapData.events) {
          this.mapEvents = markRaw(mapEvents);
          this.enemies = enemies;
          this.treasureBoxes = treasureBoxes;
          this.regularEvents = markRaw(regularEvents);

          if (this.eventTools.show) {
            this.refreshEventRows();
          }

          return;
        }

        // Single pass through events - classify each one
        for (let i = 1; i < this.mapData.events.length; i++) {
          const event = this.mapData.events[i];
          if (!event || event.x === undefined || event.y === undefined)
            continue;

          // Add to main events list
          mapEvents.push(event);

          // Get corresponding game event for dynamic data
          const gameEvent = $gameMap._events[i];

          // Check if it's an enemy first
          if (gameEvent && this.isEnemyEvent(gameEvent)) {
            const page =
              typeof gameEvent.page === "function" ? gameEvent.page() : null;

            enemies.push({
              id: gameEvent._eventId || i,
              x: gameEvent._x !== undefined ? gameEvent._x : event.x,
              y: gameEvent._y !== undefined ? gameEvent._y : event.y,
              direction: gameEvent._direction || 2,
              moving: page ? Number(page.moveType) > 0 : false,
              characterName:
                gameEvent._characterName || page?.image?.characterName || "",
              characterIndex:
                gameEvent._characterIndex ?? page?.image?.characterIndex ?? 0,
            });
          }
          // If not enemy, check if it's a treasure
          else if (this.isTreasureEvent(event)) {
            treasureBoxes.push({
              x: event.x,
              y: event.y,
              id: event.id,
              name: event.name,
            });
          }
          // If neither enemy nor treasure, add to regular events
          else {
            regularEvents.push(event);
          }
        }

        this.mapEvents = markRaw(mapEvents);
        this.enemies = enemies;
        this.treasureBoxes = treasureBoxes;
        this.regularEvents = markRaw(regularEvents);

        if (this.eventTools.show) {
          this.refreshEventRows();
        }
      } catch (error: any) {
        console.warn("Could not get map events:", error);
      }
    },

    isEnemyEvent(event: any) {
      return MapEventClassifier.isEnemyEvent(event);
    },

    isTreasureEvent(event: any) {
      return MapEventClassifier.isTreasureEvent(event);
    },

    updateEnemyPositions() {
      try {
        let changed = false;
        this.enemies.forEach((enemy: any) => {
          const gameEvent = $gameMap._events[enemy.id];
          if (gameEvent) {
            const page =
              typeof gameEvent.page === "function" ? gameEvent.page() : null;
            const moving = page ? Number(page.moveType) > 0 : false;

            if (
              enemy.x !== gameEvent._x ||
              enemy.y !== gameEvent._y ||
              enemy.direction !== gameEvent._direction ||
              enemy.moving !== moving
            ) {
              changed = true;
            }
            enemy.x = gameEvent._x;
            enemy.y = gameEvent._y;
            enemy.direction = gameEvent._direction || 2;
            enemy.moving = moving;
          }
        });
        if (changed) this.needsRedraw = true;
      } catch (error: any) {
        console.warn("Could not update enemy positions:", error);
      }
    },

    checkForMapChange() {
      try {
        const currentMapId = this.getCurrentMapId();

        if (currentMapId <= 0) {
          // 标题画面等没有当前地图的场景：清空后记下 0，
          // 否则每个周期都会当成「地图正在加载」反复重试。
          if (this.lastKnownMapId !== 0) {
            this.updateCurrentMapData();
            this.lastKnownMapId = 0;
          }
          return;
        }

        const dataMap = typeof $dataMap === "undefined" ? null : $dataMap;
        const mapChanged = currentMapId !== this.lastKnownMapId;
        // 读档回到同一张地图时 mapId 不变，但 $dataMap 已经换成新对象。
        const dataChanged = this.mapData !== dataMap;

        if (mapChanged || dataChanged) {
          const loaded = this.updateCurrentMapData();

          if (!loaded) {
            // 地图数据还没加载完：不记录新的 mapId，下个周期继续重试。
            // 否则面板会一直停在上一张地图上，直到下一次切图。
            this.needsRedraw = true;
            return;
          }

          this.updateMapEvents();
          this.lastKnownMapId = currentMapId;
          this.needsRedraw = true;

          this.$nextTick(() => {
            if (this.isCanvasVisible) this.renderMap();
          });
        }
      } catch (error: any) {
        console.warn("Could not check for map change:", error);
      }
    },
  },
});
</script>
