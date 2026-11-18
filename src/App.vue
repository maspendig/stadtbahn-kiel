<script setup lang="ts">
import { onMounted } from 'vue'
import Map from 'ol/Map.js'
import OSM from 'ol/source/OSM.js'
import TileLayer from 'ol/layer/Tile.js'
import ImageLayer from 'ol/layer/Image.js'
import ImageArcGISRest from 'ol/source/ImageArcGISRest.js'
import View from 'ol/View.js'
import 'ol/ol.css'

// create map onMounted to make sure the map div is already existing
onMounted(() => {
  new Map({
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
})
</script>

<template>
  <div id="map" />
</template>

<style scoped>
#map {
  width: 100%;
  height: 100vh;
}

</style>
