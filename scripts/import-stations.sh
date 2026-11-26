#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

GEOSERVER_URL="${GEOSERVER_URL:-http://localhost:8080/geoserver}"
GEOSERVER_USER="${GEOSERVER_USER:-admin}"
GEOSERVER_PASSWORD="${GEOSERVER_PASSWORD:-geoserver}"
GEOSERVER_CONTAINER="${GEOSERVER_CONTAINER:-stadtbahn-geoserver}"
GEOSERVER_DATA_DIR="${GEOSERVER_DATA_DIR:-/opt/geoserver_data}"
GEOSERVER_IMPORT_DIR="${GEOSERVER_IMPORT_DIR:-$GEOSERVER_DATA_DIR/imports}"
GDAL_IMAGE="${GDAL_IMAGE:-ghcr.io/osgeo/gdal:alpine-small-latest}"

WORKSPACE="stadtbahn"
STORE="stations"
LAYER="stations"
SOURCE_DIR="$ROOT_DIR/geodata"
SOURCE_FILE="$SOURCE_DIR/stations.geojson"
GEOPACKAGE="$SOURCE_DIR/stations.gpkg"

AUTH=(-u "$GEOSERVER_USER:$GEOSERVER_PASSWORD")

if ! docker inspect "$GEOSERVER_CONTAINER" >/dev/null 2>&1; then
  echo "GeoServer container '$GEOSERVER_CONTAINER' is not running." >&2
  echo "Start it with: docker compose up -d" >&2
  exit 1
fi

if ! curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/about/version.json" >/dev/null; then
  echo "GeoServer is not reachable at $GEOSERVER_URL." >&2
  exit 1
fi

if [[ ! -f "$SOURCE_FILE" ]]; then
  echo "Source file not found: $SOURCE_FILE" >&2
  exit 1
fi

echo "Converting $SOURCE_FILE to GeoPackage..."
rm -f "$GEOPACKAGE"
docker run --rm \
  -v "$SOURCE_DIR:/data" \
  "$GDAL_IMAGE" \
  ogr2ogr -f GPKG "/data/$STORE.gpkg" "/data/$LAYER.geojson" \
    -nln "$LAYER" \
    -a_srs EPSG:4326 \
    -lco GEOMETRY_NAME=geom

echo "Ensuring workspace '$WORKSPACE' exists..."
if ! curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE.json" >/dev/null 2>&1; then
  curl -fsS "${AUTH[@]}" \
    -X POST \
    -H 'Content-Type: application/json' \
    -d "{\"workspace\":{\"name\":\"$WORKSPACE\"}}" \
    "$GEOSERVER_URL/rest/workspaces" >/dev/null
fi

if curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/stadtbahn/featuretypes/$LAYER.json" >/dev/null 2>&1; then
  echo "Removing legacy '$WORKSPACE:$LAYER' layer..."
  curl -fsS "${AUTH[@]}" \
    -X DELETE \
    "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/stadtbahn/featuretypes/$LAYER?recurse=true" >/dev/null
fi

if curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$STORE.json" >/dev/null 2>&1; then
  echo "Removing existing datastore '$STORE'..."
  curl -fsS "${AUTH[@]}" \
    -X DELETE \
    "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$STORE?recurse=true" >/dev/null
fi

docker exec "$GEOSERVER_CONTAINER" mkdir -p "$GEOSERVER_IMPORT_DIR"
docker cp "$GEOPACKAGE" "$GEOSERVER_CONTAINER:$GEOSERVER_IMPORT_DIR/$STORE.gpkg"

echo "Creating datastore '$STORE'..."
curl -fsS "${AUTH[@]}" \
  -X POST \
  -H 'Content-Type: application/json' \
  -d "{
    \"dataStore\": {
      \"name\": \"$STORE\",
      \"type\": \"GeoPackage\",
      \"enabled\": true,
      \"workspace\": { \"name\": \"$WORKSPACE\" },
      \"connectionParameters\": {
        \"entry\": [
          { \"@key\": \"database\", \"$\": \"$GEOSERVER_IMPORT_DIR/$STORE.gpkg\" },
          { \"@key\": \"dbtype\", \"$\": \"geopkg\" }
        ]
      }
    }
  }" \
  "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores" >/dev/null

echo "Publishing layer '$LAYER'..."
curl -fsS "${AUTH[@]}" \
  -X POST \
  -H 'Content-Type: application/json' \
  -d "{
    \"featureType\": {
      \"name\": \"$LAYER\",
      \"nativeName\": \"$LAYER\",
      \"title\": \"Stadtbahn-Stationen\",
      \"srs\": \"EPSG:4326\",
      \"enabled\": true
    }
  }" \
  "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$STORE/featuretypes?recalculate=nativebbox,latlonbbox" >/dev/null

WFS_URL="$GEOSERVER_URL/$WORKSPACE/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=$WORKSPACE:$LAYER&outputFormat=application/json"
if ! curl -fsS "$WFS_URL" >/dev/null; then
  echo "Import finished, but the WFS layer did not respond." >&2
  exit 1
fi

echo "Imported '$WORKSPACE:$LAYER' successfully."
echo "WFS: $WFS_URL"
echo "Tip: if the GeoServer container is recreated, run this script again."
