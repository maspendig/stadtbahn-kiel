<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useTransitStore } from '@/stores/transit'

const transitStore = useTransitStore()
const {
  selectedStation,
  selectedStationLines,
  startId,
  destinationId,
} = storeToRefs(transitStore)

const isStart = computed(() =>
  Boolean(selectedStation.value) && selectedStation.value?.id === startId.value,
)
const isDestination = computed(() =>
  Boolean(selectedStation.value) && selectedStation.value?.id === destinationId.value,
)
</script>

<template>
  <aside
    v-if="selectedStation"
    class="fixed right-4 top-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-white/95 p-4 shadow-lg ring-1 ring-black/10 backdrop-blur"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-gray-900">
          {{ selectedStation.name }}
        </h2>
        <div
          v-if="isStart || isDestination"
          class="mt-1 flex flex-wrap gap-1.5"
        >
          <span
            v-if="isStart"
            class="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700"
          >
            Aktueller Start
          </span>
          <span
            v-if="isDestination"
            class="rounded-full bg-gray-200 px-2 py-0.5 text-[11px] font-semibold text-gray-700"
          >
            Aktuelles Ziel
          </span>
        </div>
      </div>
      <button
        type="button"
        class="rounded-md p-1 text-lg leading-none text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
        aria-label="Infobox schließen"
        @click="transitStore.closeStation()"
      >
        ×
      </button>
    </div>

    <div class="mt-3">
      <p class="mb-1.5 text-xs font-medium text-gray-600">
        Linien
      </p>
      <div
        v-if="selectedStationLines.length > 0"
        class="flex flex-wrap gap-1.5"
      >
        <span
          v-for="line in selectedStationLines"
          :key="line.id"
          class="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
          :style="{ backgroundColor: line.color }"
        >
          {{ line.name }}
        </span>
      </div>
      <p
        v-else
        class="text-xs text-gray-500"
      >
        Keine Linienzuordnung
      </p>
    </div>

    <div class="mt-4 grid grid-cols-2 gap-2">
      <button
        type="button"
        class="rounded-md bg-blue-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
        :disabled="isStart"
        @click="transitStore.setStart(selectedStation.id)"
      >
        Als Start setzen
      </button>
      <button
        type="button"
        class="rounded-md bg-gray-900 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
        :disabled="isDestination"
        @click="transitStore.setDestination(selectedStation.id)"
      >
        Als Ziel setzen
      </button>
    </div>
  </aside>
</template>
