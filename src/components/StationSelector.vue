<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type Map from 'ol/Map.js'
import { fromLonLat } from 'ol/proj.js'
import { useTransitStore } from '@/stores/transit'

const props = defineProps<{ map: Map | null }>()

const transitStore = useTransitStore()
const {
  stations,
  startId,
  destinationId,
  route,
  routeSegments,
  routeError,
  loading: dataLoading,
  error: dataError,
} = storeToRefs(transitStore)

const isFlyingOver = ref(false)
let flyoverFrame: number | null = null

const selectClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:bg-gray-100'

const canChoose = computed(() =>
  !dataLoading.value
  && !dataError.value
  && stations.value.length > 0,
)
const canStartFlyover = computed(() =>
  Boolean(route.value) && routeSegments.value.length > 0,
)

function stopFlyover () {
  if (flyoverFrame !== null) {
    cancelAnimationFrame(flyoverFrame)
    flyoverFrame = null
  }

  isFlyingOver.value = false
}

function buildFlyoverPath (): [number, number][] {
  const path: [number, number][] = []

  for (const segment of routeSegments.value) {
    for (const coordinate of segment.coordinates) {
      const projected = fromLonLat(coordinate) as [number, number]
      const previous = path.at(-1)

      if (
        previous
        && previous[0] === projected[0]
        && previous[1] === projected[1]
      ) {
        continue
      }

      path.push(projected)
    }
  }

  return path
}

function interpolatePoint (
  path: [number, number][],
  cumulative: number[],
  distance: number,
): [number, number] {
  let low = 0
  let high = path.length - 1

  while (low < high) {
    const middle = Math.floor((low + high) / 2)

    if ((cumulative[middle] ?? 0) < distance) {
      low = middle + 1
    } else {
      high = middle
    }
  }

  const endIndex = Math.max(1, low)
  const start = path[endIndex - 1]
  const end = path[endIndex]

  if (!start || !end) {
    return path[0] ?? [0, 0]
  }

  const startDistance = cumulative[endIndex - 1] ?? 0
  const endDistance = cumulative[endIndex] ?? startDistance
  const segmentLength = endDistance - startDistance
  const t = segmentLength > 0
    ? (distance - startDistance) / segmentLength
    : 0

  return [
    start[0] + t * (end[0] - start[0]),
    start[1] + t * (end[1] - start[1]),
  ]
}

function easeInOutCubic (value: number): number {
  return value < 0.5
    ? 4 * value ** 3
    : 1 - (-2 * value + 2) ** 3 / 2
}

function startFlyover () {
  const map = props.map

  if (!map || !canStartFlyover.value) {
    return
  }

  stopFlyover()

  const path = buildFlyoverPath()

  if (path.length < 2) {
    return
  }

  const view = map.getView()
  const cumulative = [0]

  for (let index = 1; index < path.length; index++) {
    const previous = path[index - 1]
    const current = path[index]

    if (!previous || !current) {
      continue
    }

    cumulative.push(
      (cumulative[index - 1] ?? 0)
      + Math.hypot(current[0] - previous[0], current[1] - previous[1]),
    )
  }

  const totalLength = cumulative.at(-1) ?? 0

  if (totalLength === 0) {
    return
  }

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const coordinate of path) {
    minX = Math.min(minX, coordinate[0])
    minY = Math.min(minY, coordinate[1])
    maxX = Math.max(maxX, coordinate[0])
    maxY = Math.max(maxY, coordinate[1])
  }

  const size = map.getSize()
  const startZoom = view.getZoom() ?? 13
  const fitZoom = size
    ? view.getZoomForResolution(
        view.getResolutionForExtent([minX, minY, maxX, maxY], size),
      ) ?? startZoom
    : startZoom
  const cruiseZoom = Math.max(10, Math.min(fitZoom, 14))
  const endZoom = Math.min(15, cruiseZoom + 1.5)
  const duration = Math.max(5000, Math.min(15000, (totalLength / 2200) * 1000))
  const startedAt = performance.now()
  const firstPoint = path[0]
  const lastPoint = path.at(-1)

  if (!firstPoint || !lastPoint) {
    return
  }

  isFlyingOver.value = true
  view.setCenter(firstPoint)
  view.setZoom(startZoom)

  const animate = (now: number) => {
    const progress = Math.min(1, (now - startedAt) / duration)
    const centerProgress = easeInOutCubic(progress)
    const center = interpolatePoint(path, cumulative, centerProgress * totalLength)
    let zoom = cruiseZoom

    if (progress < 0.2) {
      zoom = startZoom + (cruiseZoom - startZoom) * easeInOutCubic(progress / 0.2)
    } else if (progress > 0.8) {
      zoom = cruiseZoom + (endZoom - cruiseZoom) * easeInOutCubic((progress - 0.8) / 0.2)
    }

    view.setCenter(center)
    view.setZoom(zoom)

    if (progress < 1) {
      flyoverFrame = requestAnimationFrame(animate)
      return
    }

    view.setCenter(lastPoint)
    view.setZoom(endZoom)
    flyoverFrame = null
    isFlyingOver.value = false
  }

  flyoverFrame = requestAnimationFrame(animate)
}

function toggleFlyover () {
  if (isFlyingOver.value) {
    stopFlyover()
    return
  }

  startFlyover()
}

watch([startId, destinationId], () => {
  void transitStore.calculateRoute()
})

watch(routeSegments, () => {
  if (isFlyingOver.value) {
    stopFlyover()
  }
})

onBeforeUnmount(stopFlyover)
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

    <div class="mt-4 grid grid-cols-2 gap-2">
      <button
        type="button"
        class="rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="!startId && !destinationId"
        @click="transitStore.resetRouting()"
      >
        Routing zurücksetzen
      </button>
      <button
        type="button"
        class="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
        :disabled="!canStartFlyover"
        @click="toggleFlyover"
      >
        {{ isFlyingOver ? 'Flyover stoppen' : 'Flyover starten' }}
      </button>
    </div>
  </section>
</template>
