export type LineStationRow = {
	lineId: string
	lineName: string
	lineColor: string
	stationId: string
	stationName: string
	sequence: number
}

export type RouteEdge = {
	toStationId: string
	lineId: string
	lineName: string
	lineColor: string
}

export type RouteLine = {
	lineId: string
	lineName: string
	lineColor: string
}

export type RouteResult = {
	stationIds: string[]
	edges: RouteEdge[]
	lines: RouteLine[]
	transferCount: number
}

export type AdjacencyGraph = Map<string, Map<string, RouteLine[]>>

type LineState = {
	cost: number
	previousLineId: string | null
}

export function buildAdjacency (rows: LineStationRow[]): AdjacencyGraph {
	const byLine = new Map<string, LineStationRow[]>()

	for (const row of rows) {
		const lineRows = byLine.get(row.lineId) ?? []
		lineRows.push(row)
		byLine.set(row.lineId, lineRows)
	}

	const graph: AdjacencyGraph = new Map()

	for (const lineRows of byLine.values()) {
		lineRows.sort((a, b) => a.sequence - b.sequence)

		for (let index = 0; index < lineRows.length - 1; index++) {
			const from = lineRows[index]
			const to = lineRows[index + 1]

			if (!from || !to) {
				continue
			}

			const line: RouteLine = {
				lineId: to.lineId,
				lineName: to.lineName,
				lineColor: to.lineColor,
			}

			addConnection(graph, from.stationId, to.stationId, line)
			addConnection(graph, to.stationId, from.stationId, line)
		}
	}

	return graph
}

function addConnection (
	graph: AdjacencyGraph,
	fromStationId: string,
	toStationId: string,
	line: RouteLine,
) {
	const neighbors = graph.get(fromStationId) ?? new Map<string, RouteLine[]>()
	const lines = neighbors.get(toStationId) ?? []

	if (!lines.some((candidate) => candidate.lineId === line.lineId)) {
		lines.push(line)
	}

	neighbors.set(toStationId, lines)
	graph.set(fromStationId, neighbors)
}

export function findRouteBfs (
	graph: AdjacencyGraph,
	startStationId: string,
	destinationStationId: string,
): RouteResult | null {
	if (startStationId === destinationStationId) {
		return null
	}

	const stationIds = findStationPath(graph, startStationId, destinationStationId)

	if (!stationIds) {
		return null
	}

	const lineOptions = buildLineOptions(graph, stationIds)

	if (!lineOptions) {
		return null
	}

	const chosenLines = chooseLines(lineOptions)

	if (!chosenLines) {
		return null
	}

	const edges = buildRouteEdges(stationIds, chosenLines)

	if (!edges) {
		return null
	}

	const lines = collapseLines(chosenLines)

	return {
		stationIds,
		edges,
		lines,
		transferCount: Math.max(0, lines.length - 1),
	}
}

function findStationPath (
	graph: AdjacencyGraph,
	startStationId: string,
	destinationStationId: string,
): string[] | null {
	const queue = [startStationId]
	const previous = new Map<string, string | null>([
		[startStationId, null],
	])

	for (let index = 0; index < queue.length; index++) {
		const currentStationId = queue[index]

		if (!currentStationId) {
			continue
		}

		if (currentStationId === destinationStationId) {
			break
		}

		for (const neighborStationId of graph.get(currentStationId)?.keys() ?? []) {
			if (previous.has(neighborStationId)) {
				continue
			}

			previous.set(neighborStationId, currentStationId)
			queue.push(neighborStationId)
		}
	}

	if (!previous.has(destinationStationId)) {
		return null
	}

	const stationIds = [destinationStationId]
	let currentStationId = destinationStationId

	while (currentStationId !== startStationId) {
		const previousStationId = previous.get(currentStationId)

		if (!previousStationId) {
			return null
		}

		stationIds.unshift(previousStationId)
		currentStationId = previousStationId
	}

	return stationIds
}

function buildLineOptions (
	graph: AdjacencyGraph,
	stationIds: string[],
): RouteLine[][] | null {
	const lineOptions: RouteLine[][] = []

	for (let index = 0; index < stationIds.length - 1; index++) {
		const fromStationId = stationIds[index]
		const toStationId = stationIds[index + 1]

		if (!fromStationId || !toStationId) {
			return null
		}

		const options = graph.get(fromStationId)?.get(toStationId) ?? []

		if (options.length === 0) {
			return null
		}

		lineOptions.push(options)
	}

	return lineOptions
}

function buildRouteEdges (
	stationIds: string[],
	chosenLines: RouteLine[],
): RouteEdge[] | null {
	const edges: RouteEdge[] = []

	for (let index = 0; index < chosenLines.length; index++) {
		const line = chosenLines[index]
		const toStationId = stationIds[index + 1]

		if (!line || !toStationId) {
			return null
		}

		edges.push({
			toStationId,
			lineId: line.lineId,
			lineName: line.lineName,
			lineColor: line.lineColor,
		})
	}

	return edges
}

function collapseLines (chosenLines: RouteLine[]): RouteLine[] {
	const lines: RouteLine[] = []

	for (const line of chosenLines) {
		if (lines.at(-1)?.lineId === line.lineId) {
			continue
		}

		lines.push(line)
	}

	return lines
}

function chooseLines (optionsPerLeg: RouteLine[][]): RouteLine[] | null {
	const firstOptions = optionsPerLeg[0]

	if (!firstOptions || firstOptions.length === 0) {
		return null
	}

	const states: Array<Map<string, LineState>> = [createInitialStates(firstOptions)]

	for (let index = 1; index < optionsPerLeg.length; index++) {
		const previousStates = states[index - 1]
		const options = optionsPerLeg[index]

		if (!previousStates || !options || options.length === 0) {
			return null
		}

		states.push(advanceStates(previousStates, options))
	}

	const lastStates = states.at(-1)
	const bestLineId = lastStates ? findBestLineId(lastStates) : null

	if (!bestLineId) {
		return null
	}

	const chosenLineIds = backtrackLines(states, bestLineId)

	if (!chosenLineIds) {
		return null
	}

	return resolveLines(chosenLineIds, optionsPerLeg)
}

function createInitialStates (options: RouteLine[]): Map<string, LineState> {
	return new Map(options.map((line) => [
		line.lineId,
		{ cost: 0, previousLineId: null },
	]))
}

function advanceStates (
	previousStates: Map<string, LineState>,
	options: RouteLine[],
): Map<string, LineState> {
	const currentStates = new Map<string, LineState>()

	for (const option of options) {
		let bestCost = Number.POSITIVE_INFINITY
		let bestPreviousLineId: string | null = null

		for (const [previousLineId, previousState] of previousStates) {
			const cost = previousState.cost + (previousLineId === option.lineId ? 0 : 1)

			if (cost < bestCost) {
				bestCost = cost
				bestPreviousLineId = previousLineId
			}
		}

		if (bestPreviousLineId) {
			currentStates.set(option.lineId, {
				cost: bestCost,
				previousLineId: bestPreviousLineId,
			})
		}
	}

	return currentStates
}

function findBestLineId (states: Map<string, LineState>): string | null {
	let bestLineId: string | null = null
	let bestCost = Number.POSITIVE_INFINITY

	for (const [lineId, state] of states) {
		if (state.cost < bestCost) {
			bestCost = state.cost
			bestLineId = lineId
		}
	}

	return bestLineId
}

function backtrackLines (
	states: Array<Map<string, LineState>>,
	bestLineId: string,
): string[] | null {
	const chosenLineIds: string[] = []
	let currentLineId: string | null = bestLineId

	for (let index = states.length - 1; index >= 0; index--) {
		if (!currentLineId) {
			return null
		}

		chosenLineIds.unshift(currentLineId)
		currentLineId = states[index]?.get(currentLineId)?.previousLineId ?? null
	}

	return chosenLineIds
}

function resolveLines (
	lineIds: string[],
	optionsPerLeg: RouteLine[][],
): RouteLine[] | null {
	const lines = lineIds.map((lineId, index) =>
		optionsPerLeg[index]?.find((candidate) => candidate.lineId === lineId),
	)

	return lines.every((line): line is RouteLine => Boolean(line))
		? lines
		: null
}

export type RouteSegment = {
	lineId: string
	lineName: string
	lineColor: string
	coordinates: [number, number][]
}

type LineProjection = {
	segmentIndex: number
	point: [number, number]
	measure: number
}

export function sliceLineBetweenStations (
	coordinates: [number, number][],
	from: [number, number],
	to: [number, number],
): [number, number][] {
	const fromProjection = projectOnLine(coordinates, from)
	const toProjection = projectOnLine(coordinates, to)

	if (!fromProjection || !toProjection) {
		return []
	}

	if (fromProjection.measure <= toProjection.measure) {
		return sliceForward(coordinates, fromProjection, toProjection)
	}

	return sliceForward(coordinates, toProjection, fromProjection).reverse()
}

function projectOnLine (
	coordinates: [number, number][],
	point: [number, number],
): LineProjection | null {
	if (coordinates.length < 2) {
		return null
	}

	const [lon, lat] = point
	let bestDistance = Number.POSITIVE_INFINITY
	let bestProjection: LineProjection | null = null
	let cumulative = 0

	for (let index = 0; index < coordinates.length - 1; index++) {
		const start = coordinates[index]
		const end = coordinates[index + 1]

		if (!start || !end) {
			continue
		}

		const originLat = (start[1] + end[1]) / 2
		const [ax, ay] = toLocalMeters(start[0], start[1], originLat)
		const [bx, by] = toLocalMeters(end[0], end[1], originLat)
		const [px, py] = toLocalMeters(lon, lat, originLat)
		const vx = bx - ax
		const vy = by - ay
		const wx = px - ax
		const wy = py - ay
		const denominator = vx * vx + vy * vy
		const t = denominator === 0
			? 0
			: Math.max(0, Math.min(1, (wx * vx + wy * vy) / denominator))
		const closest: [number, number] = [
			start[0] + t * (end[0] - start[0]),
			start[1] + t * (end[1] - start[1]),
		]
		const distance = haversineMeters(point, closest)
		const segmentLength = haversineMeters(start, end)

		if (distance < bestDistance) {
			bestDistance = distance
			bestProjection = {
				segmentIndex: index,
				point: closest,
				measure: cumulative + t * segmentLength,
			}
		}

		cumulative += segmentLength
	}

	return bestProjection
}

function sliceForward (
	coordinates: [number, number][],
	from: LineProjection,
	to: LineProjection,
): [number, number][] {
	const result: [number, number][] = [from.point]

	for (let index = from.segmentIndex + 1; index <= to.segmentIndex; index++) {
		const coordinate = coordinates[index]

		if (coordinate) {
			result.push(coordinate)
		}
	}

	result.push(to.point)

	return result.filter((coordinate, index) => {
		const previous = result[index - 1]
		return !previous || previous[0] !== coordinate[0] || previous[1] !== coordinate[1]
	})
}

function toLocalMeters (lon: number, lat: number, originLat: number): [number, number] {
	return [
		lon * 111320 * Math.cos((originLat * Math.PI) / 180),
		lat * 110574,
	]
}

function haversineMeters (a: [number, number], b: [number, number]): number {
	const radius = 6371008.8
	const lon1 = (a[0] * Math.PI) / 180
	const lat1 = (a[1] * Math.PI) / 180
	const lon2 = (b[0] * Math.PI) / 180
	const lat2 = (b[1] * Math.PI) / 180
	const h = Math.sin((lat2 - lat1) / 2) ** 2 +
		Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2

	return 2 * radius * Math.asin(Math.sqrt(h))
}
