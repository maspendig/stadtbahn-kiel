<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onBeforeUnmount, watch } from 'vue'
import Feature, { type FeatureLike } from 'ol/Feature.js'
import type Map from 'ol/Map.js'
import type MapBrowserEvent from 'ol/MapBrowserEvent.js'
import LineString from 'ol/geom/LineString.js'
import Overlay from 'ol/Overlay.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import { fromLonLat } from 'ol/proj.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'
import { useTransitStore } from '@/stores/transit'

const props = defineProps<{ map: Map | null }>()

const transitStore = useTransitStore()
const { lines, route } = storeToRefs(transitStore)

let hoveredFeature: FeatureLike | null = null
let lineLayer: VectorLayer<VectorSource> | null = null
let tooltipElement: HTMLDivElement | null = null
let tooltip: Overlay | null = null
let currentMap: Map | null = null

function syncLines () {
  const source = lineLayer?.getSource()

  if (!source) {
    return
  }

  source.clear()
  hoveredFeature = null
  tooltip?.setPosition(undefined)
  source.addFeatures(lines.value.map((line) => {
    const feature = new Feature({
      geometry: new LineString(line.coordinates.map((coordinate) => fromLonLat(coordinate))),
      line_id: line.id,
      name: line.name,
      color: line.color,
    })
    feature.setId(line.id)

    return feature
  }))
}

function lineStyle (feature: FeatureLike): Style {
  const hovered = feature === hoveredFeature
  const routeActive = Boolean(route.value)

  return new Style({
    zIndex: hovered && !routeActive ? 1000 : 0,
    stroke: new Stroke({
      color: routeActive
        ? hovered ? '#6b7280' : '#9ca3af'
        : String(feature.get('color') ?? '#8a660d'),
      width: hovered ? 8 : 5,
    }),
  })
}

function clearHover () {
  hoveredFeature = null
  lineLayer?.changed()
  tooltip?.setPosition(undefined)

  const target = currentMap?.getTargetElement()
  if (target) {
    target.style.cursor = ''
  }
}

function handlePointerMove (event: MapBrowserEvent) {
  if (!currentMap || !lineLayer) {
    return
  }

  const feature = currentMap.forEachFeatureAtPixel(
    event.pixel,
    (candidate) => candidate,
    {
      layerFilter: (candidateLayer) => candidateLayer === lineLayer,
      hitTolerance: 8,
    },
  )

  if (feature !== hoveredFeature) {
    hoveredFeature = feature ?? null
    lineLayer.changed()
  }

  const target = currentMap.getTargetElement()
  if (target) {
    target.style.cursor = feature ? 'pointer' : ''
  }

  if (!feature) {
    tooltip?.setPosition(undefined)
    return
  }

  if (tooltipElement) {
    tooltipElement.textContent = String(feature.get('name') ?? 'Linie')
  }

  tooltip?.setPosition(event.coordinate)
}

function setup (map: Map) {
  lineLayer = new VectorLayer({
    source: new VectorSource(),
    style: lineStyle,
  })
  lineLayer.setZIndex(10)

  tooltipElement = document.createElement('div')
  tooltipElement.className = 'whitespace-nowrap rounded bg-white px-2 py-1 text-[13px] font-semibold text-gray-900 shadow-md pointer-events-none'
  tooltip = new Overlay({
    element: tooltipElement,
    positioning: 'top-center',
    offset: [0, 14],
    stopEvent: false,
  })

  map.addLayer(lineLayer)
  map.addOverlay(tooltip)
  map.on('pointermove', handlePointerMove)
  map.getViewport()?.addEventListener('mouseleave', clearHover)
  currentMap = map

  syncLines()
}

function teardown () {
  if (!currentMap) {
    return
  }

  currentMap.un('pointermove', handlePointerMove)
  currentMap.getViewport()?.removeEventListener('mouseleave', clearHover)

  if (tooltip) {
    currentMap.removeOverlay(tooltip)
    tooltip.setMap(null)
    tooltip = null
  }

  tooltipElement?.remove()
  tooltipElement = null

  if (lineLayer) {
    currentMap.removeLayer(lineLayer)
    lineLayer = null
  }

  hoveredFeature = null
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

watch(lines, syncLines)
watch(route, () => lineLayer?.changed())

onBeforeUnmount(teardown)
</script>

<template>
  <slot />
</template>
