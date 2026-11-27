import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type Station = {
	id: string
	name: string
	lines: number[]
	lonLat: [number, number]
}

type StationFeature = {
	geometry: {
		coordinates?: number[]
	}
	properties: {
		station_id?: string
		name?: string
		lines?: string | number | number[] | null
	}
}

type StationCollection = {
	features: StationFeature[]
}

const STATIONS_WFS_URL =
  '/geoserver/stadtbahn/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=stadtbahn:stations&outputFormat=application/json'

function parseLineIds (value: StationFeature['properties']['lines']): number[] {
	if (value == null) {
		return []
	}

	const values = Array.isArray(value) ? value : [value]

	return values
		.flatMap((entry) => String(entry).split(/[;,]/))
		.map(Number)
		.filter(Number.isInteger)
}

export const useStationsStore = defineStore('stations', () => {
	const stations = ref<Station[]>([])
	const loading = ref(false)
	const error = ref('')
	let pendingLoad: Promise<void> | null = null

	const isLoaded = computed(() => stations.value.length > 0)

	async function fetchStations () {
		loading.value = true
		error.value = ''

		try {
			const response = await fetch(STATIONS_WFS_URL)

			if (!response.ok) {
				throw new Error(`Stationen konnten nicht geladen werden (${response.status})`)
			}

			const data = (await response.json()) as StationCollection

			stations.value = data.features
				.map((feature) => {
					const coordinates = feature.geometry.coordinates
					const lon = coordinates?.[0]
					const lat = coordinates?.[1]

					return {
						id: String(feature.properties.station_id ?? ''),
						name: String(feature.properties.name ?? ''),
						lines: parseLineIds(feature.properties.lines),
						lonLat: [lon, lat] as [number, number],
					}
				})
				.filter((station) => (
					station.id &&
					station.name &&
					Number.isFinite(station.lonLat[0]) &&
					Number.isFinite(station.lonLat[1])
				))
				.sort((a, b) => a.name.localeCompare(b.name, 'de'))
		} catch (cause) {
			error.value = cause instanceof Error ? cause.message : 'Stationen konnten nicht geladen werden'
		} finally {
			loading.value = false
		}
	}

	async function load () {
		if (isLoaded.value) {
			return
		}

		if (!pendingLoad) {
			pendingLoad = fetchStations().finally(() => {
				pendingLoad = null
			})
		}

		await pendingLoad
	}

	return {
		stations,
		loading,
		error,
		isLoaded,
		load,
	}
})
