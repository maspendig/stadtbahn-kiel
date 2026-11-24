#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

GEOSERVER_URL="${GEOSERVER_URL:-http://localhost:8080/geoserver}"
GEOSERVER_USER="${GEOSERVER_USER:-admin}"
GEOSERVER_PASSWORD="${GEOSERVER_PASSWORD:-geoserver}"
GEOSERVER_CONTAINER="${GEOSERVER_CONTAINER:-stadtbahn-geoserver}"
GEOSERVER_DATA_DIR="${GEOSERVER_DATA_DIR:-/opt/geoserver_data}"
GDAL_IMAGE="${GDAL_IMAGE:-ghcr.io/osgeo/gdal:alpine-small-latest}"

WORKSPACE="stadtbahn"
STORE="stadtbahn"
SOURCE_DIR="$ROOT_DIR/geodata"
GEOPACKAGE="$SOURCE_DIR/stadtbahn.gpkg"
LAYERS=(stations lines line_segments)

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

rm -f "$GEOPACKAGE"

FOUND_LAYERS=()
for layer in "${LAYERS[@]}"; do
  source_file="$SOURCE_DIR/$layer.geojson"

  if [[ ! -f "$source_file" ]]; then
    echo "Skipping '$layer': $source_file not found."
    continue
  fi

  echo "Converting '$layer' to GeoPackage..."
  if [[ ! -f "$GEOPACKAGE" ]]; then
    docker run --rm \
      -v "$SOURCE_DIR:/data" \
      "$GDAL_IMAGE" \
      ogr2ogr -f GPKG "/data/stadtbahn.gpkg" "/data/$layer.geojson" \
        -nln "$layer" \
        -a_srs EPSG:4326 \
        -lco GEOMETRY_NAME=geom
  else
    docker run --rm \
      -v "$SOURCE_DIR:/data" \
      "$GDAL_IMAGE" \
      ogr2ogr -f GPKG -update "/data/stadtbahn.gpkg" "/data/$layer.geojson" \
        -nln "$layer" \
        -a_srs EPSG:4326 \
        -lco GEOMETRY_NAME=geom
  fi

  FOUND_LAYERS+=("$layer")
done

if [[ ${#FOUND_LAYERS[@]} -eq 0 ]]; then
  echo "No GeoJSON sources found in $SOURCE_DIR." >&2
  exit 1
fi

echo "Ensuring workspace '$WORKSPACE' exists..."
if ! curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE.json" >/dev/null 2>&1; then
  curl -fsS "${AUTH[@]}" \
    -X POST \
    -H 'Content-Type: application/json' \
    -d "{\"workspace\":{\"name\":\"$WORKSPACE\"}}" \
    "$GEOSERVER_URL/rest/workspaces" >/dev/null
fi

for old_store in stations "$STORE"; do
  if curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$old_store.json" >/dev/null 2>&1; then
    echo "Removing existing datastore '$old_store'..."
    curl -fsS "${AUTH[@]}" \
      -X DELETE \
      "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$old_store?recurse=true" >/dev/null
  fi
done

docker exec "$GEOSERVER_CONTAINER" mkdir -p "$GEOSERVER_DATA_DIR/data/$WORKSPACE"
docker cp "$GEOPACKAGE" "$GEOSERVER_CONTAINER:$GEOSERVER_DATA_DIR/data/$WORKSPACE/$STORE.gpkg"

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
          { \"@key\": \"database\", \"$\": \"$GEOSERVER_DATA_DIR/data/$WORKSPACE/$STORE.gpkg\" },
          { \"@key\": \"dbtype\", \"$\": \"geopkg\" }
        ]
      }
    }
  }" \
  "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores" >/dev/null

for layer in "${FOUND_LAYERS[@]}"; do
  case "$layer" in
    stations) title="Stadtbahn-Stationen" ;;
    lines) title="Stadtbahn-Linien" ;;
    line_segments) title="Stadtbahn-Liniensegmente" ;;
    *) title="$layer" ;;
  esac

  echo "Publishing feature type '$layer'..."
  curl -fsS "${AUTH[@]}" \
    -X POST \
    -H 'Content-Type: application/json' \
    -d "{
      \"featureType\": {
        \"name\": \"$layer\",
        \"nativeName\": \"$layer\",
        \"title\": \"$title\",
        \"srs\": \"EPSG:4326\",
        \"enabled\": true
      }
    }" \
    "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$STORE/featuretypes?recalculate=nativebbox,latlonbbox" >/dev/null

  WFS_URL="$GEOSERVER_URL/$WORKSPACE/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=$WORKSPACE:$layer&outputFormat=application/json"
  if ! curl -fsS "$WFS_URL" >/dev/null; then
    echo "Import finished, but WFS layer '$WORKSPACE:$layer' did not respond." >&2
    exit 1
  fi
done

echo "Increasing WFS coordinate precision..."
curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/settings.json" \
  | jq '.global.settings.numDecimals = 7' \
  | curl -fsS "${AUTH[@]}" \
      -X PUT \
      -H 'Content-Type: application/json' \
      --data-binary @- \
      "$GEOSERVER_URL/rest/settings" >/dev/null

echo "Geodata imported successfully."
echo "Layers: ${FOUND_LAYERS[*]}"
echo "Tip: if the GeoServer container is recreated, run this script again."
