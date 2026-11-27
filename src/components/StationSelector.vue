<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, watch } from 'vue'
import { useTransitStore } from '@/stores/transit'

const transitStore = useTransitStore()
const {
  stations,
  startId,
  destinationId,
  route,
  routeError,
  loading: dataLoading,
  error: dataError,
} = storeToRefs(transitStore)

const selectClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:bg-gray-100'

const canChoose = computed(() =>
  !dataLoading.value
  && !dataError.value
  && stations.value.length > 0,
)

watch([startId, destinationId], () => {
  void transitStore.calculateRoute()
})
</script>

<template>
  <section class="fixed left-4 top-4 z-50 w-80 rounded-xl bg-white/95 p-4 shadow-lg ring-1 ring-black/10 backdrop-blur">
    <h2 class="text-sm font-semibold text-gray-900">
      Strecke auswählen
    </h2>

    <div class="mt-4 space-y-4">
      <div>
        <label
          for="start-station"
          class="mb-1 block text-xs font-medium text-gray-600"
        >
          Start
        </label>
        <select
          id="start-station"
          v-model="startId"
          :class="selectClass"
          :disabled="!canChoose"
        >
          <option
            value=""
            disabled
          >
            Station wählen
          </option>
          <option
            v-for="station in stations"
            :key="`start-${station.id}`"
            :value="station.id"
            :disabled="station.id === destinationId"
          >
            {{ station.name }}
          </option>
        </select>
      </div>

      <div>
        <label
          for="destination-station"
          class="mb-1 block text-xs font-medium text-gray-600"
        >
          Ziel
        </label>
        <select
          id="destination-station"
          v-model="destinationId"
          :class="selectClass"
          :disabled="!canChoose"
        >
          <option
            value=""
            disabled
          >
            Station wählen
          </option>
          <option
            v-for="station in stations"
            :key="`destination-${station.id}`"
            :value="station.id"
            :disabled="station.id === startId"
          >
            {{ station.name }}
          </option>
        </select>
      </div>
    </div>

    <p
      v-if="dataLoading"
      class="mt-3 text-xs text-gray-500"
    >
      Netzwerkdaten werden geladen …
    </p>
    <p
      v-else-if="dataError"
      class="mt-3 text-xs text-red-600"
    >
      {{ dataError }}
    </p>

    <div
      v-if="route"
      class="mt-4 border-t border-gray-200 pt-3"
    >
      <p class="text-xs font-medium text-gray-900">
        {{ route.stationIds.length }} Stationen ·
        {{ route.transferCount === 1 ? '1 Umstieg' : `${route.transferCount} Umstiege` }}
      </p>
      <div class="mt-2 flex flex-wrap gap-1.5">
        <span
          v-for="line in route.lines"
          :key="line.lineId"
          class="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
          :style="{ backgroundColor: line.lineColor }"
        >
          {{ line.lineName }}
        </span>
      </div>
    </div>
    <p
      v-else-if="routeError"
      class="mt-3 text-xs text-red-600"
    >
      {{ routeError }}
    </p>

    <button
      type="button"
      class="mt-4 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      :disabled="!startId && !destinationId"
      @click="transitStore.resetRouting()"
    >
      Routing zurücksetzen
    </button>
  </section>
</template>
