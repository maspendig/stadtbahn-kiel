<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import Map from 'ol/Map.js'
import View from 'ol/View.js'
import ImageLayer from 'ol/layer/Image.js'
import TileLayer from 'ol/layer/Tile.js'
import ImageArcGISRest from 'ol/source/ImageArcGISRest.js'
import OSM from 'ol/source/OSM.js'
import { defaults as defaultControls } from 'ol/control/defaults.js'
import StationMarker from '@/components/StationMarker.vue'
import StationInfoBox from '@/components/StationInfoBox.vue'
import StationSelector from '@/components/StationSelector.vue'
import 'ol/ol.css'
import LinesLayer from '@/components/LinesLayer.vue'
import RouteLayer from '@/components/RouteLayer.vue'
import { useTransitStore } from '@/stores/transit'

const map = shallowRef<Map | null>(null)
const transitStore = useTransitStore()

// create map onMounted to make sure the map div is already existing
onMounted(() => {
  map.value = new Map({
    target: 'map',
    keyboardEventTarget: document,
    controls: defaultControls({
      zoomOptions: {
        className: 'ol-zoom top-auto! left-auto! bottom-8! right-4!',
        zoomInClassName: 'ol-zoom-in',
        zoomOutClassName: 'ol-zoom-out',
      },
    }),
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

  void transitStore.load()
})
</script>

<template>
  <div
    id="map"
    tabindex="0"
  />
  <StationSelector :map="map" />
  <StationInfoBox />
  <LinesLayer :map="map" />
  <StationMarker :map="map" />
  <RouteLayer :map="map" />
</template>

<style scoped>
#map {
  width: 100%;
  height: 100vh;
}
</style>
