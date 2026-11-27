<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, watch } from 'vue'
import Feature, { type FeatureLike } from 'ol/Feature.js'
import type Map from 'ol/Map.js'
import LineString from 'ol/geom/LineString.js'
import Point from 'ol/geom/Point.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import { fromLonLat } from 'ol/proj.js'
import Icon from 'ol/style/Icon.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'
import { useTransitStore } from '@/stores/transit'

const props = defineProps<{ map: Map | null }>()

const transitStore = useTransitStore()
const {
  route,
  routeSegments,
  stations,
  startId,
  destinationId,
} = storeToRefs(transitStore)

const startStation = computed(() =>
  stations.value.find((station) => station.id === startId.value) ?? null,
)
const finishStation = computed(() =>
  stations.value.find((station) => station.id === destinationId.value) ?? null,
)

let routeLayer: VectorLayer<VectorSource> | null = null
let markerLayer: VectorLayer<VectorSource> | null = null
let currentMap: Map | null = null

function svgIcon (svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const START_ICON = svgIcon(`
  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="14" fill="#16a34a" stroke="#ffffff" stroke-width="2"/>
    <path d="M12.5 9.5 23 16 12.5 22.5Z" fill="#ffffff"/>
  </svg>
`)

const FINISH_ICON = svgIcon(`
  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="14" fill="#ffffff" stroke="#111827" stroke-width="2"/>
    <path d="M11 8v16" stroke="#111827" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M11 9h11v7H11z" fill="#ffffff" stroke="#111827" stroke-width="1.5"/>
    <path d="M11 9h3.5v3.5H11zM18 12.5h4V16h-4z" fill="#111827"/>
  </svg>
`)

function routeStyle (feature: FeatureLike): Style[] {
  return [
    new Style({
      stroke: new Stroke({
        color: '#ffffff',
        width: 9,
      }),
    }),
    new Style({
      stroke: new Stroke({
        color: String(feature.get('color') ?? '#2563eb'),
        width: 5,
      }),
    }),
  ]
}

function markerStyle (feature: FeatureLike): Style {
  return new Style({
    image: new Icon({
      src: feature.get('kind') === 'start' ? START_ICON : FINISH_ICON,
      anchor: [0.5, 0.5],
    }),
  })
}

function syncRoute () {
  const routeSource = routeLayer?.getSource()
  const markerSource = markerLayer?.getSource()

  if (!routeSource || !markerSource || !routeLayer || !markerLayer) {
    return
  }

  routeSource.clear()
  markerSource.clear()

  const active = Boolean(route.value)
  routeLayer.setVisible(active)
  markerLayer.setVisible(active)

  if (!active) {
    return
  }

  routeSource.addFeatures(routeSegments.value.map((segment) => new Feature({
    geometry: new LineString(segment.coordinates.map((coordinate) => fromLonLat(coordinate))),
    line_id: segment.lineId,
    name: segment.lineName,
    color: segment.lineColor,
    kind: 'route',
  })))

  if (startStation.value) {
    markerSource.addFeature(new Feature({
      geometry: new Point(fromLonLat(startStation.value.lonLat)),
      station_id: startStation.value.id,
      kind: 'start',
    }))
  }

  if (finishStation.value) {
    markerSource.addFeature(new Feature({
      geometry: new Point(fromLonLat(finishStation.value.lonLat)),
      station_id: finishStation.value.id,
      kind: 'finish',
    }))
  }
}

function setup (map: Map) {
  routeLayer = new VectorLayer({
    source: new VectorSource(),
    style: routeStyle,
    visible: false,
  })
  routeLayer.setZIndex(50)

  markerLayer = new VectorLayer({
    source: new VectorSource(),
    style: markerStyle,
    visible: false,
  })
  markerLayer.setZIndex(150)

  map.addLayer(routeLayer)
  map.addLayer(markerLayer)
  currentMap = map
  syncRoute()
}

function teardown () {
  if (!currentMap) {
    return
  }

  if (routeLayer) {
    currentMap.removeLayer(routeLayer)
    routeLayer = null
  }

  if (markerLayer) {
    currentMap.removeLayer(markerLayer)
    markerLayer = null
  }

  currentMap = null
}

watch(
  () => props.map,
  (map) => {
    teardown()
    if (map) {
      setup(map)
    }
  },
  { immediate: true },
)

watch([routeSegments, startStation, finishStation], syncRoute)

onBeforeUnmount(teardown)
</script>

<template>
  <slot />
</template>
