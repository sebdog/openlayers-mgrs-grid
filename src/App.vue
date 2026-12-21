<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Feature from 'ol/Feature.js'
import GeometryCollection from 'ol/geom/GeometryCollection.js'
import LineString from 'ol/geom/LineString.js'
import OLMap from 'ol/Map.js'
import OLPoint from 'ol/geom/Point.js'
import { fromLonLat, transform, transformExtent } from 'ol/proj.js'
import { Fill, Stroke, Style, Text } from 'ol/style.js'
import TileLayer from 'ol/layer/Tile.js'
import VectorLayer from 'ol/layer/Vector.js'
import VectorSource from 'ol/source/Vector.js'
import OSM from 'ol/source/OSM.js'
import View from 'ol/View.js'
import { Bounds, Point as GridPoint } from '@ngageoint/grid-js'
import { GridType, GridZones, MGRS, UTM } from '@ngageoint/mgrs-js'

const mapElement = ref(null)
const horizontalAxis = ref('Longitude')
const verticalAxis = ref('Latitude')
let map

function getGridType(resolution) {
  if (resolution > 15000) return GridType.GZD
  if (resolution > 1500) return GridType.HUNDRED_KILOMETER
  if (resolution > 150) return GridType.TEN_KILOMETER
  if (resolution > 15) return GridType.KILOMETER
  if (resolution > 1.5) return GridType.HUNDRED_METER
  if (resolution > 0.15) return GridType.TEN_METER
  return GridType.METER
}

function isDiagonalGridLine(line, zone) {
  const point1 = line.getPoint1().toDegrees()
  const point2 = line.getPoint2().toDegrees()
  const utm1 = UTM.from(point1, zone.getNumber(), zone.getHemisphere())
  const utm2 = UTM.from(point2, zone.getNumber(), zone.getHemisphere())

  return Math.abs(utm1.getEasting() - utm2.getEasting()) > 1 &&
    Math.abs(utm1.getNorthing() - utm2.getNorthing()) > 1
}

onMounted(() => {
  const gridTypes = [
    GridType.GZD,
    GridType.HUNDRED_KILOMETER,
    GridType.TEN_KILOMETER,
    GridType.KILOMETER,
    GridType.HUNDRED_METER,
    GridType.TEN_METER,
    GridType.METER,
  ]
  const gridFeatures = new Map(
    gridTypes.map((gridType) => [
      gridType,
      new Feature({
        geometry: new GeometryCollection([]),
        gridType,
      }),
    ]),
  )
  const gridSource = new VectorSource({ wrapX: false })
  gridSource.addFeatures([...gridFeatures.values()])
  const gridStyles = new Map([
    [
      GridType.GZD,
      new Style({ stroke: new Stroke({ color: '#c93434', width: 1.6 }) }),
    ],
    [
      GridType.HUNDRED_KILOMETER,
      new Style({ stroke: new Stroke({ color: '#27834d', width: 1.2 }) }),
    ],
    [
      GridType.TEN_KILOMETER,
      new Style({ stroke: new Stroke({ color: '#202326', width: 1 }) }),
    ],
    [
      GridType.KILOMETER,
      new Style({ stroke: new Stroke({ color: '#202326', width: 1 }) }),
    ],
    [
      GridType.HUNDRED_METER,
      new Style({ stroke: new Stroke({ color: '#202326', width: 1 }) }),
    ],
    [
      GridType.TEN_METER,
      new Style({ stroke: new Stroke({ color: '#202326', width: 1 }) }),
    ],
    [
      GridType.METER,
      new Style({ stroke: new Stroke({ color: '#202326', width: 1 }) }),
    ],
  ])
  const gridLayer = new VectorLayer({
    source: gridSource,
    style: (feature) => gridStyles.get(feature.get('gridType')),
  })
  const axisSource = new VectorSource({ wrapX: false })
  const axisLayer = new VectorLayer({
    source: axisSource,
    declutter: true,
    style: (feature) => new Style({
      text: new Text({
        text: feature.get('label'),
        font: '600 11px "Segoe UI", sans-serif',
        fill: new Fill({ color: '#264c4b' }),
        stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.96)', width: 3 }),
        textAlign: feature.get('axis') === 'northing' ? 'right' : 'center',
        offsetX: feature.get('axis') === 'northing' ? -8 : 0,
        offsetY: feature.get('axis') === 'easting' ? -12 : 0,
      }),
    }),
  })

  map = new OLMap({
    target: mapElement.value,
    layers: [
      new TileLayer({
        source: new OSM(),
      }),
      gridLayer,
      axisLayer,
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
      for (const feature of gridFeatures.values()) {
        feature.setGeometry(new GeometryCollection([]))
      }
      axisSource.clear(true)
      return
    }

    const gridType = getGridType(view.getResolution())
    const visibleGridTypes = [GridType.GZD]
    if (gridType !== GridType.GZD) {
      visibleGridTypes.push(GridType.HUNDRED_KILOMETER)
    }
    if (gridType !== GridType.GZD && gridType !== GridType.HUNDRED_KILOMETER) {
      visibleGridTypes.push(gridType)
    }
    const geometries = new Map(gridTypes.map((type) => [type, []]))
    const labelCandidates = []
    const width = size[0]
    const height = size[1]

    for (const zone of GridZones.getZones(gridBounds)) {
      for (const lineType of visibleGridTypes) {
        const lines = zone.getLines(gridBounds, lineType) ?? []
        for (const line of lines) {
          // Discard clipped edge stubs that are not aligned to either UTM axis.
          if (lineType !== GridType.GZD && isDiagonalGridLine(line, zone)) continue

          const point1 = line.getPoint1().toDegrees()
          const point2 = line.getPoint2().toDegrees()
          const coordinate1 = transform(
            [point1.getLongitude(), point1.getLatitude()],
            'EPSG:4326',
            view.getProjection(),
          )
          const coordinate2 = transform(
            [point2.getLongitude(), point2.getLatitude()],
            'EPSG:4326',
            view.getProjection(),
          )
          geometries.get(lineType).push(new LineString([coordinate1, coordinate2]))

          if (lineType !== gridType) continue

          const pixel1 = map.getPixelFromCoordinate(coordinate1)
          const pixel2 = map.getPixelFromCoordinate(coordinate2)
          if (!pixel1 || !pixel2) continue

          const isEastingLine = Math.abs(pixel2[0] - pixel1[0]) < Math.abs(pixel2[1] - pixel1[1])
          const axis = isEastingLine ? 'easting' : 'northing'
          const edge = isEastingLine ? 'bottom' : 'right'
          const edgePosition = edge === 'bottom' ? height - 24 : width - 18
          const delta = edge === 'bottom' ? pixel2[1] - pixel1[1] : pixel2[0] - pixel1[0]

          if (delta === 0) continue

          const start = edge === 'bottom' ? pixel1[1] : pixel1[0]
          const fraction = (edgePosition - start) / delta
          if (fraction < 0 || fraction > 1) continue

          const pixel = [
            pixel1[0] + fraction * (pixel2[0] - pixel1[0]),
            pixel1[1] + fraction * (pixel2[1] - pixel1[1]),
          ]
          if (
            (axis === 'easting' && (pixel[0] < 24 || pixel[0] > width - 96)) ||
            (axis === 'northing' && (pixel[1] < 100 || pixel[1] > height - 140))
          ) {
            continue
          }

          const coordinate = transform(
            map.getCoordinateFromPixel(pixel),
            view.getProjection(),
            'EPSG:4326',
          )
          let label
          if (gridType === GridType.GZD) {
            const value = axis === 'easting' ? coordinate[0] : coordinate[1]
            const direction = axis === 'easting'
              ? value < 0 ? 'W' : 'E'
              : value < 0 ? 'S' : 'N'
            label = `${Math.round(Math.abs(value))}°${direction}`
          } else {
            const mgrs = MGRS.from(
              GridPoint.point(
                Math.max(-179.999999, Math.min(179.999999, coordinate[0])),
                Math.max(-79.999999, Math.min(83.999999, coordinate[1])),
              ),
            )
            const value = axis === 'easting' ? mgrs.getUTMEasting() : mgrs.getUTMNorthing()
            const meters = Math.round(value / gridType) * gridType
            label = `${mgrs.getZone()} ${axis === 'easting' ? 'E' : 'N'} ${meters}`
          }

          labelCandidates.push({
            axis,
            label,
            pixel,
            position: axis === 'easting' ? pixel[0] : pixel[1],
          })
        }
      }
    }

    for (const [type, feature] of gridFeatures) {
      feature.setGeometry(new GeometryCollection(geometries.get(type)))
    }
    horizontalAxis.value = gridType === GridType.GZD ? 'Longitude' : 'MGRS Easting (m)'
    verticalAxis.value = gridType === GridType.GZD ? 'Latitude' : 'MGRS Northing (m)'

    const labels = []
    for (const axis of ['easting', 'northing']) {
      const candidates = labelCandidates
        .filter((candidate) => candidate.axis === axis)
        .sort((a, b) => a.position - b.position)
      let previousPosition = -Infinity
      for (const candidate of candidates) {
        if (candidate.position - previousPosition < 72) continue
        labels.push(
          new Feature({
            geometry: new OLPoint(map.getCoordinateFromPixel(candidate.pixel)),
            axis,
            label: candidate.label,
          }),
        )
        previousPosition = candidate.position
      }
    }

    axisSource.clear(true)
    axisSource.addFeatures(labels)
  }

  map.on('moveend', updateGrid)
  map.once('postrender', updateGrid)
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
      <p>Pan and zoom to explore. Grid coordinates are labeled along the map edges.</p>
      <div class="axis-names" aria-label="Map axes">
        <span>{{ horizontalAxis }}</span>
        <span>{{ verticalAxis }}</span>
      </div>
      <div class="map-card-footer">
        <span class="legend-item"><span class="grid-swatch gzd-swatch"></span>GZD (4Q)</span>
        <span class="legend-item"><span class="grid-swatch hundred-km-swatch"></span>100 km (4QFJ)</span>
        <span class="legend-item"><span class="grid-swatch detail-swatch"></span>Higher precision</span>
        <span class="legend-item"><span class="legend-dot"></span>OpenStreetMap</span>
      </div>
    </aside>
  </main>
</template>
