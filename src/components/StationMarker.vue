<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onBeforeUnmount, watch } from 'vue'
import type { FeatureLike } from 'ol/Feature.js'
import Feature from 'ol/Feature.js'
import type Map from 'ol/Map.js'
import type MapBrowserEvent from 'ol/MapBrowserEvent.js'
import Point from 'ol/geom/Point.js'
import Overlay from 'ol/Overlay.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import { fromLonLat } from 'ol/proj.js'
import Circle from 'ol/style/Circle.js'
import Fill from 'ol/style/Fill.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'
import { useTransitStore } from '@/stores/transit'

const props = defineProps<{ map: Map | null }>()

const transitStore = useTransitStore()
const { stations, selectedStationId } = storeToRefs(transitStore)

let hoveredFeature: FeatureLike | null = null
let stationLayer: VectorLayer<VectorSource> | null = null
let tooltipElement: HTMLDivElement | null = null
let tooltip: Overlay | null = null
let currentMap: Map | null = null

function syncStations () {
  const source = stationLayer?.getSource()

  if (!source) {
    return
  }

  source.clear()
  hoveredFeature = null
  tooltip?.setPosition(undefined)
  source.addFeatures(stations.value.map((station) => {
    const feature = new Feature({
      geometry: new Point(fromLonLat(station.lonLat)),
      station_id: station.id,
      name: station.name,
      lines: station.lineIds,
    })
    feature.setId(station.id)

    return feature
  }))
}

function stationStyle (feature: FeatureLike): Style {
  const selected = String(feature.get('station_id') ?? '') === selectedStationId.value

  return new Style({
    image: new Circle({
      radius: selected ? 8 : feature === hoveredFeature ? 7 : 5.5,
      fill: new Fill({ color: '#ffffff' }),
      stroke: new Stroke({
        color: selected ? '#2563eb' : '#111111',
        width: selected ? 3 : 2,
      }),
    }),
  })
}

function handleClick (event: MapBrowserEvent) {
  if (!currentMap || !stationLayer) {
    return
  }

  const feature = currentMap.forEachFeatureAtPixel(
    event.pixel,
    (candidate) => candidate,
    {
      layerFilter: (candidateLayer) => candidateLayer === stationLayer,
      hitTolerance: 10,
    },
  )

  if (feature) {
    transitStore.selectStation(String(feature.get('station_id') ?? ''))
    return
  }

  transitStore.closeStation()
}

function clearHover () {
  hoveredFeature = null
  stationLayer?.changed()
  tooltip?.setPosition(undefined)

  const target = currentMap?.getTargetElement()
  if (target) {
    target.style.cursor = ''
  }
}

function handlePointerMove (event: MapBrowserEvent) {
  if (!currentMap || !stationLayer) {
    return
  }

  const feature = currentMap.forEachFeatureAtPixel(
    event.pixel,
    (candidate) => candidate,
    {
      layerFilter: (candidateLayer) => candidateLayer === stationLayer,
      hitTolerance: 10,
    },
  )

  if (feature !== hoveredFeature) {
    hoveredFeature = feature ?? null
    stationLayer.changed()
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
    tooltipElement.textContent = String(feature.get('name') ?? 'Station')
  }

  tooltip?.setPosition(event.coordinate)
}

function setup (map: Map) {
  stationLayer = new VectorLayer({
    source: new VectorSource(),
    style: stationStyle,
  })
  stationLayer.setZIndex(100)

  tooltipElement = document.createElement('div')
  tooltipElement.className = 'whitespace-nowrap rounded bg-white px-2 py-1 text-[13px] font-semibold text-gray-900 shadow-md pointer-events-none'
  tooltip = new Overlay({
    element: tooltipElement,
    positioning: 'bottom-center',
    offset: [0, -12],
    stopEvent: false,
  })

  map.addLayer(stationLayer)
  map.addOverlay(tooltip)
  map.on('pointermove', handlePointerMove)
  map.on('singleclick', handleClick)
  map.getViewport()?.addEventListener('mouseleave', clearHover)
  currentMap = map

  syncStations()
}

function teardown () {
  if (!currentMap) {
    return
  }

  currentMap.un('pointermove', handlePointerMove)
  currentMap.un('singleclick', handleClick)
  currentMap.getViewport()?.removeEventListener('mouseleave', clearHover)

  if (tooltip) {
    currentMap.removeOverlay(tooltip)
    tooltip.setMap(null)
    tooltip = null
  }

  tooltipElement?.remove()
  tooltipElement = null

  if (stationLayer) {
    currentMap.removeLayer(stationLayer)
    stationLayer = null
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

watch(stations, syncStations)
watch(selectedStationId, () => stationLayer?.changed())

onBeforeUnmount(teardown)
</script>

<template>
  <slot />
</template>
