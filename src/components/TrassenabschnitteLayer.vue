<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import type { FeatureLike } from 'ol/Feature.js'
import type Map from 'ol/Map.js'
import type MapBrowserEvent from 'ol/MapBrowserEvent.js'
import Overlay from 'ol/Overlay.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'

const props = defineProps<{ map: Map | null }>()

const TRASSEN_WFS_URL =
  '/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:trassenabschnitte&outputFormat=application/json'

const defaultStyle = new Style({
  stroke: new Stroke({
    color: '#333333',
    width: 2,
    lineDash: [8, 6],
  }),
})

const hoverStyle = new Style({
  stroke: new Stroke({
    color: '#d81e05',
    width: 4,
  }),
})

let hoveredFeature: FeatureLike | null = null
let trassenLayer: VectorLayer<VectorSource> | null = null
let tooltipElement: HTMLDivElement | null = null
let tooltip: Overlay | null = null
let currentMap: Map | null = null

function trassenStyle (feature: FeatureLike): Style {
  return feature === hoveredFeature ? hoverStyle : defaultStyle
}

function clearHover () {
  hoveredFeature = null
  trassenLayer?.changed()
  tooltip?.setPosition(undefined)

  const target = currentMap?.getTargetElement()
  if (target) {
    target.style.cursor = ''
  }
}

function handlePointerMove (event: MapBrowserEvent) {
  if (!currentMap || !trassenLayer) {
    return
  }

  const feature = currentMap.forEachFeatureAtPixel(
    event.pixel,
    (candidate) => candidate,
    {
      layerFilter: (candidateLayer) => candidateLayer === trassenLayer,
      hitTolerance: 8,
    },
  )

  if (feature !== hoveredFeature) {
    hoveredFeature = feature ?? null
    trassenLayer.changed()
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
    tooltipElement.textContent = String(
      feature.get('Name') ?? feature.get('name') ?? 'Unbenannter Abschnitt',
    )
  }

  tooltip?.setPosition(event.coordinate)
}

function setup (map: Map) {
  trassenLayer = new VectorLayer({
    source: new VectorSource({
      url: TRASSEN_WFS_URL,
      format: new GeoJSON({ featureProjection: 'EPSG:3857' }),
    }),
    style: trassenStyle,
  })
  trassenLayer.setZIndex(5)

  tooltipElement = document.createElement('div')
  tooltipElement.className = 'trassen-tooltip'

  tooltip = new Overlay({
    element: tooltipElement,
    positioning: 'bottom-center',
    offset: [0, -12],
    stopEvent: false,
  })

  map.addLayer(trassenLayer)
  map.addOverlay(tooltip)
  map.on('pointermove', handlePointerMove)
  map.getViewport()?.addEventListener('mouseleave', clearHover)
  currentMap = map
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

  if (trassenLayer) {
    currentMap.removeLayer(trassenLayer)
    trassenLayer = null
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

<style>
.trassen-tooltip {
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  background: #ffffff;
  box-shadow: 0 2px 8px rgb(0 0 0 / 25%);
  color: #111827;
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
}
</style>
