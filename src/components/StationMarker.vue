<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import type Map from 'ol/Map.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import Circle from 'ol/style/Circle.js'
import Fill from 'ol/style/Fill.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'

const props = defineProps<{ map: Map | null }>()

const STATIONS_WFS_URL =
  '/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:stations&outputFormat=application/json'

const stationStyle = new Style({
  image: new Circle({
    radius: 6,
    fill: new Fill({ color: '#d81e05' }),
    stroke: new Stroke({ color: '#ffffff', width: 2 }),
  }),
})

let stationLayer: VectorLayer<VectorSource> | null = null
let currentMap: Map | null = null

function setup (map: Map) {
  stationLayer = new VectorLayer({
    source: new VectorSource({
      url: STATIONS_WFS_URL,
      format: new GeoJSON({ featureProjection: 'EPSG:3857' }),
    }),
    style: stationStyle,
  })
  stationLayer.setZIndex(20)

  map.addLayer(stationLayer)
  currentMap = map
}

function teardown () {
  if (!currentMap) {
    return
  }

  if (stationLayer) {
    currentMap.removeLayer(stationLayer)
    stationLayer = null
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

onBeforeUnmount(teardown)
</script>

<template>
  <slot />
</template>
