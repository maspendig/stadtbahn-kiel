<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import Map from 'ol/Map.js'
import View from 'ol/View.js'
import ImageLayer from 'ol/layer/Image.js'
import TileLayer from 'ol/layer/Tile.js'
import ImageArcGISRest from 'ol/source/ImageArcGISRest.js'
import OSM from 'ol/source/OSM.js'
import LinesLayer from '@/components/LinesLayer.vue'
import StationMarker from '@/components/StationMarker.vue'
import TrassenabschnitteLayer from '@/components/TrassenabschnitteLayer.vue'
import 'ol/ol.css'

const map = shallowRef<Map | null>(null)

// create map onMounted to make sure the map div is already existing
onMounted(() => {
  map.value = new Map({
    target: 'map',
    layers: [
      new TileLayer({
        source: new OSM(),
      }),
      new ImageLayer({
        source: new ImageArcGISRest({
          url: 'https://ims.kiel.de/geodatenextern/rest/services/Stadtplan/Stadtbahn_IBS1/MapServer',
          params: { layers: 'show:9' },
        }),
      }),
    ],
    view: new View({
      center: [1130469, 7233453], // Kiel
      zoom: 13,
    }),
  })

  ;(window as unknown as { __stadtbahnMap: Map }).__stadtbahnMap = map.value
})
</script>

<template>
  <div id="map" />
  <!-- <TrassenabschnitteLayer :map="map" /> -->
  <LinesLayer :map="map" />
  <StationMarker :map="map" />
</template>

<style scoped>
#map {
  width: 100%;
  height: 100vh;
}
</style>
