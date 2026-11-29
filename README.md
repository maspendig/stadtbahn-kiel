# Stadtbahn Kiel

Interactive web map for the planned Stadtbahn network in Kiel. It visualizes
lines, stations and route sections, lets you pick a start and destination
station, calculates a route, and offers an animated flyover along the selected
route.

The frontend is built with Vue 3, Vite, TypeScript, Pinia and OpenLayers. Map
data is served by GeoServer via WFS from a single GeoPackage
(`geodata/stadtbahn.gpkg`).

## Requirements

- Node.js `^22.18.0` or `>=24.12.0`
- Docker with Docker Compose (or Podman with a `docker` shim)

## Build and run the frontend

```sh
npm install
npm run dev
```

The development server proxies `/geoserver` to `http://127.0.0.1:8080`.

For a production build:

```sh
npm run build
npm run preview
```

## Start GeoServer with the GeoPackage

Start GeoServer:

```sh
docker compose up -d
```

Then import the GeoPackage and publish the layers:

```sh
./scripts/import-stadtbahn-gpkg.sh
```

The script copies the existing `geodata/stadtbahn.gpkg` into the running
GeoServer container, creates the `stadtbahn` workspace and GeoPackage
datastore, and publishes the `lines`, `stations`, `trassenabschnitte` and
`station_lines` layers.

To rebuild the GeoPackage from the GeoJSON sources instead, run
`scripts/build-stadtbahn-gpkg.py` beforehand (requires Python 3 and Docker
for the GDAL image).

GeoServer is available at <http://localhost:8080/geoserver> (default login:
`admin` / `geoserver`). Re-run the import script whenever the GeoPackage
changes or the container is recreated.

## Lint and type-check

```sh
npm run lint
npm run type-check
```
