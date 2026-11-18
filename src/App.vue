<script setup lang="ts">
import { onMounted } from 'vue'
import Map from 'ol/Map.js'
import OSM from 'ol/source/OSM.js'
import TileLayer from 'ol/layer/Tile.js'
import View from 'ol/View.js'
// src/App.vue <script setup>
import 'ol/ol.css'

// create map onMounted to make sure the map div is already existing
onMounted(() => {
  new Map({
    target: 'map',
    layers: [
      new TileLayer({
        source: new OSM(),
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
