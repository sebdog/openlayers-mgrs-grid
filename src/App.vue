<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Feature from 'ol/Feature.js'
import GeometryCollection from 'ol/geom/GeometryCollection.js'
import LineString from 'ol/geom/LineString.js'
import Map from 'ol/Map.js'
import { fromLonLat, transform, transformExtent } from 'ol/proj.js'
import { Stroke, Style } from 'ol/style.js'
import TileLayer from 'ol/layer/Tile.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import OSM from 'ol/source/OSM.js'
import View from 'ol/View.js'
import { Bounds } from '@ngageoint/grid-js'
import { GridType, GridZones } from '@ngageoint/mgrs-js'

const mapElement = ref(null)
let map

function getGridType(zoom) {
  if (zoom < 5) return GridType.GZD
  if (zoom < 7) return GridType.HUNDRED_KILOMETER
  if (zoom < 9) return GridType.TEN_KILOMETER
  return GridType.KILOMETER
}

onMounted(() => {
  const gridFeature = new Feature({
    geometry: new GeometryCollection([]),
    name: 'MGRS grid',
  })
  const gridSource = new VectorSource({ wrapX: false })
  gridSource.addFeature(gridFeature)
  const gridLayer = new VectorLayer({
    source: gridSource,
    style: new Style({
      stroke: new Stroke({
        color: 'rgba(24, 108, 104, 0.72)',
        width: 1,
      }),
    }),
  })

  map = new Map({
    target: mapElement.value,
    layers: [
      new TileLayer({
        source: new OSM(),
      }),
      gridLayer,
    ],
    view: new View({
      center: fromLonLat([0, 20]),
      zoom: 2,
    }),
  })

  const updateGrid = () => {
    const size = map.getSize()
    if (!size) return

    const view = map.getView()
    const [west, south, east, north] = transformExtent(
      view.calculateExtent(size),
      view.getProjection(),
      'EPSG:4326',
    )
    const gridBounds = Bounds.degrees(
      Math.max(-180, west),
      Math.max(-80, south),
      Math.min(180, east),
      Math.min(84, north),
    )

    if (gridBounds.getWest() >= gridBounds.getEast() || gridBounds.getSouth() >= gridBounds.getNorth()) {
      gridFeature.setGeometry(new GeometryCollection([]))
      return
    }

    const gridType = getGridType(view.getZoom() ?? 2)
    const geometries = []

    for (const zone of GridZones.getZones(gridBounds)) {
      const lines = zone.getLines(gridBounds, gridType) ?? []
      for (const line of lines) {
        const point1 = line.getPoint1().toDegrees()
        const point2 = line.getPoint2().toDegrees()
        geometries.push(
          new LineString([
            transform(
              [point1.getLongitude(), point1.getLatitude()],
              'EPSG:4326',
              view.getProjection(),
            ),
            transform(
              [point2.getLongitude(), point2.getLatitude()],
              'EPSG:4326',
              view.getProjection(),
            ),
          ]),
        )
      }
    }

    gridFeature.setGeometry(new GeometryCollection(geometries))
  }

  map.on('moveend', updateGrid)
  updateGrid()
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
        <span class="legend-item"><span class="grid-swatch"></span>MGRS grid</span>
        <span class="legend-item"><span class="legend-dot"></span>OpenStreetMap</span>
      </div>
    </aside>
  </main>
</template>
