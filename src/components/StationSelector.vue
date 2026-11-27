<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

type Station = {
  id: string
  name: string
}

type StationFeature = {
  properties: {
    station_id?: string
    name?: string
  }
}

type StationCollection = {
  features: StationFeature[]
}

const STATIONS_WFS_URL =
  '/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:stations&outputFormat=application/json'

const stations = ref<Station[]>([])
const loading = ref(true)
const error = ref('')
const startId = ref('')
const destinationId = ref('')

const selectClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:bg-gray-100'

const canChoose = computed(() => !loading.value && !error.value && stations.value.length > 0)

onMounted(async () => {
  try {
    const response = await fetch(STATIONS_WFS_URL)

    if (!response.ok) {
      throw new Error(`Stationen konnten nicht geladen werden (${response.status})`)
    }

    const data = (await response.json()) as StationCollection

    stations.value = data.features
      .map((feature) => ({
        id: String(feature.properties.station_id ?? ''),
        name: String(feature.properties.name ?? ''),
      }))
      .filter((station) => station.id && station.name)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Stationen konnten nicht geladen werden'
  } finally {
    loading.value = false
  }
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
      v-if="loading"
      class="mt-3 text-xs text-gray-500"
    >
      Stationen werden geladen …
    </p>
    <p
      v-else-if="error"
      class="mt-3 text-xs text-red-600"
    >
      {{ error }}
    </p>
  </section>
</template>
