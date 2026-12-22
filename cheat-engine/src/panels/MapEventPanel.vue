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

    <v-tabs v-model="activeTab" density="compact" color="primary" class="mb-2">
      <v-tab value="map">{{ t("mapEvent.tabMap") }}</v-tab>
      <v-tab value="settings">{{ t("mapEvent.tabSettings") }}</v-tab>
    </v-tabs>

    <v-window v-model="activeTab">
      <v-window-item value="map">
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
              <v-btn
                icon
                size="small"
                variant="text"
                :color="pathfindingMode ? 'primary' : undefined"
                :title="t('mapEvent.pathfind')"
                :aria-label="t('mapEvent.pathfind')"
                :aria-pressed="pathfindingMode ? 'true' : 'false'"
                @click="togglePathfindingMode()"
              >
                <v-icon size="small">mdi-map-marker-path</v-icon>
              </v-btn>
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

        <v-card
          v-if="pathfindingMode || pathRoute.length > 0"
          variant="tonal"
          class="panel-section mt-2 mb-2 map-event__path-card"
        >
          <div class="d-flex align-center flex-wrap ga-2 pa-2">
            <v-icon size="small" color="primary" aria-hidden="true"
              >mdi-map-marker-path</v-icon
            >
            <span class="text-body-small">
              {{
                pathfindingMode
                  ? t("mapEvent.pathfindHint")
                  : t("mapEvent.pathFound", {
                      steps: Math.max(0, pathRoute.length - 1),
                    })
              }}
            </span>
            <template v-if="pathRoute.length > 1">
              <v-chip size="x-small" variant="tonal">
                {{
                  t("mapEvent.pathTarget", {
                    x: pathTarget ? pathTarget.x : 0,
                    y: pathTarget ? pathTarget.y : 0,
                  })
                }}
              </v-chip>
              <v-spacer></v-spacer>
              <v-btn
                size="x-small"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-play"
                @click="moveAlongPath"
              >
                {{ t("mapEvent.pathMove") }}
              </v-btn>
              <v-btn size="x-small" variant="text" @click="clearPath">
                {{ t("mapEvent.pathClear") }}
              </v-btn>
            </template>
            <v-spacer v-else></v-spacer>
            <v-btn
              v-if="pathfindingMode"
              size="x-small"
              variant="text"
              @click="togglePathfindingMode(false)"
            >
              {{ t("common.cancel") }}
            </v-btn>
          </div>
        </v-card>

        <v-row v-if="viewMode === 'radar'" class="mb-2 pa-0">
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
      </v-window-item>

      <v-window-item value="settings">
        <div class="map-event__controls">
          <section
            class="map-event__control-card map-event__control-card--minimap"
          >
            <div class="map-event__minimap-grid">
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
                class="map-event__minimap-reset"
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
                class="map-event__minimap-field map-event__minimap-number"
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
                class="map-event__minimap-field map-event__minimap-number"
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
                :aria-label="t('mapEvent.minimapOpacity')"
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
          </section>

          <section
            class="map-event__control-card map-event__control-card--tools"
          >
            <div class="map-event__map-grid">
              <v-checkbox
                v-if="viewMode === 'radar'"
                v-model="limitedView"
                :label="t('mapEvent.limitedView')"
                color="primary"
                density="compact"
                hide-details
                class="map-event__limited-view"
              >
              </v-checkbox>
              <v-text-field
                v-model="currentMapId"
                :label="t('mapEvent.currentMapId')"
                readonly
                hide-details
                class="map-event__map-field"
              >
              </v-text-field>
              <v-text-field
                v-model="readInterval"
                :label="t('mapEvent.readInterval')"
                hide-details
                class="map-event__map-field"
                @change="onReadIntervalChange"
                @keydown.stop
              >
              </v-text-field>
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    v-bind="props"
                    size="small"
                    color="primary"
                    variant="tonal"
                    prepend-icon="mdi-wrench"
                    class="map-event__event-tools-btn"
                    @click="openEventTools"
                  >
                    {{ t("mapEvent.eventTools") }}
                  </v-btn>
                </template>
                <span>{{ t("mapEvent.eventToolsHint") }}</span>
              </v-tooltip>
            </div>
          </section>
        </div>
      </v-window-item>
    </v-window>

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
            :title="t('common.close')"
            :aria-label="t('common.close')"
            @click="eventTools.show = false"
          >
            <v-icon aria-hidden="true">mdi-close</v-icon>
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
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import PanelHeader from "../components/PanelHeader.vue";
import RefreshButton from "../components/RefreshButton.vue";
import EmptyHint from "../components/EmptyHint.vue";
import { SELF_SWITCH_KEYS } from "../js/map-event/tools.js";
import { mapEventToolsMethods } from "../js/map-event/tools-actions.js";
import type { EventInspectorRow } from "../js/map-event/inspector.js";
import { defineComponent } from "../libs/vue.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { t } from "../js/strings.js";
import { mapEventCanvasMethods } from "../js/map-event/canvas.js";
import { mapEventLabelMethods } from "../js/map-event/labels.js";
import { mapEventComputed } from "../js/map-event/computed.js";
import { mapEventLifecycleMethods } from "../js/map-event/lifecycle.js";
import { readMapLayers, subscribeMapLayers } from "../js/map/MapLayers.js";
import {
  getSharedSettingsStorage,
  loadMapEventSetting,
  normalizeBooleanSetting,
  normalizeCanvasSize,
  normalizeEventKindFilter,
  normalizeEventSort,
  normalizeEventStateFilter,
  normalizeViewMode,
  saveMapEventSetting,
} from "../js/map-event/settings.js";
import {
  readMinimapSettings,
  subscribeMinimap,
} from "../js/map/MinimapSettings.js";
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
      activeTab: "map",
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
      pathfindingMode: false,
      pathRoute: [] as Array<{ x: number; y: number }>,
      pathTarget: null as { x: number; y: number } | null,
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
      renderTimer: null as PollingTimerHandle,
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

    selectedMarker() {
      // 选中标记卡片位于画布上方；出现 / 消失后重新按剩余空间计算画布尺寸。
      this.$nextTick(() => {
        if (!this.mapData) {
          return;
        }

        this.updateCanvasSize();
        this.updateRealisticUnit();
        this.needsRedraw = true;

        if (this.isCanvasVisible) {
          this.renderMap();
        }
      });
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
    ...mapEventComputed,
  },

  methods: {
    ...mapEventCanvasMethods,
    ...mapEventToolsMethods,
    ...mapEventLabelMethods,
    ...mapEventLifecycleMethods,
    t,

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

    ...mapEventLifecycleMethods,
  },
});
</script>
