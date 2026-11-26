<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import Feature, { type FeatureLike } from 'ol/Feature.js'
import type Map from 'ol/Map.js'
import type MapBrowserEvent from 'ol/MapBrowserEvent.js'
import Overlay from 'ol/Overlay.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import { toLonLat } from 'ol/proj.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'

const props = defineProps<{ map: Map | null }>()

const LINES_WFS_URL =
  '/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:lines&outputFormat=application/json'

let hoveredFeature: FeatureLike | null = null
let lineLayer: VectorLayer<VectorSource> | null = null
let tooltipElement: HTMLDivElement | null = null
let tooltip: Overlay | null = null
let feedbackElement: HTMLDivElement | null = null
let feedback: Overlay | null = null
let feedbackTimeout: ReturnType<typeof setTimeout> | null = null
let currentMap: Map | null = null

function lineStyle (feature: FeatureLike): Style {
  return new Style({
    zIndex: feature === hoveredFeature ? 1000 : 0,
    stroke: new Stroke({
      color: String(feature.get('color') ?? '#8a660d'),
      width: feature === hoveredFeature ? 8 : 5,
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

function copyText (text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text)
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()

  return Promise.resolve()
}

function showFeedback (text: string, coordinate: number[]) {
  if (feedbackElement) {
    feedbackElement.textContent = text
  }

  feedback?.setPosition(coordinate)

  if (feedbackTimeout) {
    clearTimeout(feedbackTimeout)
  }

  feedbackTimeout = setTimeout(() => {
    feedback?.setPosition(undefined)
    feedbackTimeout = null
  }, 1800)
}

async function handleSingleClick (event: MapBrowserEvent) {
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

  const geometry = feature instanceof Feature ? feature.getGeometry() : undefined

  if (!geometry) {
    return
  }

  const closestPoint = geometry.getClosestPoint(event.coordinate)
  const [lon, lat] = toLonLat(closestPoint)

  if (lon === undefined || lat === undefined) {
    return
  }

  const text = `${lat.toFixed(6)} ${lon.toFixed(6)}`

  try {
    await copyText(text)
    showFeedback(`Copied: ${text}`, closestPoint)
  } catch {
    showFeedback('Copy failed', closestPoint)
  }
}

function setup (map: Map) {
  lineLayer = new VectorLayer({
    source: new VectorSource({
      url: LINES_WFS_URL,
      format: new GeoJSON({ featureProjection: 'EPSG:3857' }),
    }),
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

  feedbackElement = document.createElement('div')
  feedbackElement.className = 'whitespace-nowrap rounded bg-gray-900/90 px-2 py-1 text-[13px] font-semibold text-white shadow-md pointer-events-none'
  feedback = new Overlay({
    element: feedbackElement,
    positioning: 'bottom-center',
    offset: [0, -14],
    stopEvent: false,
  })

  map.addLayer(lineLayer)
  map.addOverlay(tooltip)
  map.addOverlay(feedback)
  map.on('pointermove', handlePointerMove)
  map.on('singleclick', handleSingleClick)
  map.getViewport()?.addEventListener('mouseleave', clearHover)
  currentMap = map
}

function teardown () {
  if (!currentMap) {
    return
  }

  currentMap.un('pointermove', handlePointerMove)
  currentMap.un('singleclick', handleSingleClick)
  currentMap.getViewport()?.removeEventListener('mouseleave', clearHover)

  if (feedbackTimeout) {
    clearTimeout(feedbackTimeout)
    feedbackTimeout = null
  }

  if (tooltip) {
    currentMap.removeOverlay(tooltip)
    tooltip.setMap(null)
    tooltip = null
  }

  if (feedback) {
    currentMap.removeOverlay(feedback)
    feedback.setMap(null)
    feedback = null
  }

  tooltipElement?.remove()
  tooltipElement = null

  feedbackElement?.remove()
  feedbackElement = null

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

onBeforeUnmount(teardown)
</script>

<template>
  <slot />
</template>
