<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import type { FeatureLike } from 'ol/Feature.js'
import type Map from 'ol/Map.js'
import GeoJSON from 'ol/format/GeoJSON.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import Stroke from 'ol/style/Stroke.js'
import Style from 'ol/style/Style.js'

const props = defineProps<{ map: Map | null }>()

const LINES_WFS_URL =
  '/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:lines&outputFormat=application/json'

function lineStyle (feature: FeatureLike): Style {
  return new Style({
    stroke: new Stroke({
      color: String(feature.get('color') ?? '#8a660d'),
      width: 5,
    }),
  })
}

let lineLayer: VectorLayer<VectorSource> | null = null
let currentMap: Map | null = null

function setup (map: Map) {
  lineLayer = new VectorLayer({
    source: new VectorSource({
      url: LINES_WFS_URL,
      format: new GeoJSON({ featureProjection: 'EPSG:3857' }),
    }),
    style: lineStyle,
  })
  lineLayer.setZIndex(10)

  map.addLayer(lineLayer)
  currentMap = map
}

function teardown () {
  if (!currentMap) {
    return
  }

  if (lineLayer) {
    currentMap.removeLayer(lineLayer)
    lineLayer = null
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
