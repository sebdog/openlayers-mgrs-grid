<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Map from 'ol/Map.js'
import View from 'ol/View.js'
import TileLayer from 'ol/layer/Tile.js'
import OSM from 'ol/source/OSM.js'
import { fromLonLat } from 'ol/proj.js'

const mapElement = ref(null)
let map

onMounted(() => {
  map = new Map({
    target: mapElement.value,
    layers: [
      new TileLayer({
        source: new OSM(),
      }),
    ],
    view: new View({
      center: fromLonLat([0, 20]),
      zoom: 2,
    }),
  })
})

onBeforeUnmount(() => {
  map?.setTarget(undefined)
})
</script>

<template>
  <main class="map-shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="OpenLayers map home">
        <span class="brand-mark" aria-hidden="true">
          <span></span><span></span><span></span><span></span>
        </span>
        <span>OpenLayers</span>
      </a>
      <span class="map-label"><span class="status-dot"></span> Interactive map</span>
    </header>

    <div ref="mapElement" class="map" aria-label="Interactive world map"></div>

    <aside class="map-card">
      <p class="eyebrow">YOUR MAP, YOUR WAY</p>
      <h1>Explore the world.</h1>
      <p>Pan around and zoom in to discover places on the map.</p>
      <div class="map-card-footer">
        <span class="legend-dot"></span>
        <span>OpenStreetMap</span>
      </div>
    </aside>
  </main>
</template>
