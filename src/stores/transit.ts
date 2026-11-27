import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import {
	buildAdjacency,
	findRouteBfs,
	type AdjacencyGraph,
	type LineStationRow,
	type RouteResult,
} from '@/lib/routing'

export type TransitStation = {
	id: string
	name: string
	lonLat: [number, number]
	lineIds: string[]
}

export type TransitLine = {
	id: string
	name: string
	color: string
	coordinates: [number, number][]
}

type LineFeature = {
	geometry: {
		coordinates?: [number, number][]
	}
	properties: {
		line_id?: number | string
		name?: string
		color?: string
	}
}

type LineStationFeature = {
	geometry: {
		coordinates?: number[]
	}
	properties: {
		line_id?: number | string
		line_name?: string
		line_color?: string
		station_id?: string
		station_name?: string
		station_sequence?: number
	}
}

type FeatureCollection<T> = {
	features: T[]
}

const LINES_WFS_URL =
	'/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:lines&outputFormat=application/json'
const STATION_LINES_WFS_URL =
	'/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:station_lines&outputFormat=application/json'

async function fetchCollection<T> (url: string): Promise<T[]> {
	const response = await fetch(url)

	if (!response.ok) {
		throw new Error(`Netzwerkdaten konnten nicht geladen werden (${response.status})`)
	}

	const data = (await response.json()) as FeatureCollection<T>

	return data.features
}

function parseLines (features: LineFeature[]): TransitLine[] {
	return features
		.map((feature) => ({
			id: String(feature.properties.line_id ?? ''),
			name: String(feature.properties.name ?? ''),
			color: String(feature.properties.color ?? '#111111'),
			coordinates: feature.geometry.coordinates ?? [],
		}))
		.filter((line) =>
			line.id &&
			line.name &&
			line.coordinates.length > 1,
		)
}

function parseStationLines (features: LineStationFeature[]): {
	stations: TransitStation[]
	graph: AdjacencyGraph
} {
	const rows: LineStationRow[] = []
	const stationById = new Map<string, TransitStation>()

	for (const feature of features) {
		const properties = feature.properties
		const coordinates = feature.geometry.coordinates
		const lineId = String(properties.line_id ?? '')
		const stationId = String(properties.station_id ?? '')
		const stationName = String(properties.station_name ?? '')
		const sequence = Number(properties.station_sequence ?? 0)

		if (
			!lineId ||
			!stationId ||
			!stationName ||
			!Number.isInteger(sequence) ||
			sequence <= 0
		) {
			continue
		}

		rows.push({
			lineId,
			lineName: String(properties.line_name ?? ''),
			lineColor: String(properties.line_color ?? '#111111'),
			stationId,
			stationName,
			sequence,
		})

		const existingStation = stationById.get(stationId)

		if (existingStation) {
			if (!existingStation.lineIds.includes(lineId)) {
				existingStation.lineIds.push(lineId)
			}
			continue
		}

		const lon = coordinates?.[0]
		const lat = coordinates?.[1]

		if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
			continue
		}

		stationById.set(stationId, {
			id: stationId,
			name: stationName,
			lonLat: [lon as number, lat as number],
			lineIds: [lineId],
		})
	}

	return {
		stations: [...stationById.values()]
			.sort((a, b) => a.name.localeCompare(b.name, 'de')),
		graph: buildAdjacency(rows),
	}
}

export const useTransitStore = defineStore('transit', () => {
	const stations = ref<TransitStation[]>([])
	const lines = ref<TransitLine[]>([])
	const startId = ref('')
	const destinationId = ref('')
	const route = ref<RouteResult | null>(null)
	const routeError = ref('')
	const loading = ref(false)
	const error = ref('')
	const graph = shallowRef<AdjacencyGraph | null>(null)
	let pendingLoad: Promise<void> | null = null

	const isLoaded = computed(() => stations.value.length > 0 && lines.value.length > 0)

	async function fetchTransitData () {
		loading.value = true
		error.value = ''

		try {
			const [lineFeatures, stationLineFeatures] = await Promise.all([
				fetchCollection<LineFeature>(LINES_WFS_URL),
				fetchCollection<LineStationFeature>(STATION_LINES_WFS_URL),
			])

			lines.value = parseLines(lineFeatures)
			const transit = parseStationLines(stationLineFeatures)
			stations.value = transit.stations
			graph.value = transit.graph
		} catch (cause) {
			error.value = cause instanceof Error
				? cause.message
				: 'Netzwerkdaten konnten nicht geladen werden'
		} finally {
			loading.value = false
		}
	}

	async function load () {
		if (isLoaded.value) {
			return
		}

		if (!pendingLoad) {
			pendingLoad = fetchTransitData().finally(() => {
				pendingLoad = null
			})
		}

		await pendingLoad
	}

	async function calculateRoute () {
		route.value = null
		routeError.value = ''

		if (!startId.value || !destinationId.value) {
			return
		}

		if (startId.value === destinationId.value) {
			routeError.value = 'Start und Ziel müssen unterschiedlich sein.'
			return
		}

		await load()

		if (error.value || !graph.value) {
			return
		}

		const result = findRouteBfs(graph.value, startId.value, destinationId.value)

		if (!result) {
			routeError.value = 'Keine Verbindung zwischen den Stationen gefunden.'
			return
		}

		route.value = result
	}

	return {
		stations,
		lines,
		startId,
		destinationId,
		route,
		routeError,
		loading,
		error,
		isLoaded,
		load,
		calculateRoute,
	}
})
