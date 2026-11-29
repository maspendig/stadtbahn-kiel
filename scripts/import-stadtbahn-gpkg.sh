#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

GEOSERVER_URL="${GEOSERVER_URL:-http://localhost:8080/geoserver}"
GEOSERVER_USER="${GEOSERVER_USER:-admin}"
GEOSERVER_PASSWORD="${GEOSERVER_PASSWORD:-geoserver}"
GEOSERVER_CONTAINER="${GEOSERVER_CONTAINER:-stadtbahn-geoserver}"
GEOSERVER_DATA_DIR="${GEOSERVER_DATA_DIR:-/opt/geoserver_data}"
GEOSERVER_IMPORT_DIR="${GEOSERVER_IMPORT_DIR:-$GEOSERVER_DATA_DIR/imports}"

WORKSPACE="stadtbahn"
STORE="stadtbahn"
SOURCE_DIR="$ROOT_DIR/geodata"
GEOPACKAGE="$SOURCE_DIR/stadtbahn.gpkg"

AUTH=(-u "$GEOSERVER_USER:$GEOSERVER_PASSWORD")

if [[ ! -f "$GEOPACKAGE" ]]; then
  echo "GeoPackage '$GEOPACKAGE' not found." >&2
  echo "Add it to geodata/ or build it with scripts/build-stadtbahn-gpkg.py." >&2
  exit 1
fi

if ! docker inspect "$GEOSERVER_CONTAINER" >/dev/null 2>&1; then
  echo "GeoServer container '$GEOSERVER_CONTAINER' is not running." >&2
  echo "Start it with: docker compose up -d" >&2
  exit 1
fi

if ! curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/about/version.json" >/dev/null; then
  echo "GeoServer is not reachable at $GEOSERVER_URL." >&2
  exit 1
fi

echo "Ensuring full WFS coordinate precision..."
SETTINGS_JSON="$(mktemp)"
if curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/settings.json" -o "$SETTINGS_JSON"; then
  sed -i -E 's/"numDecimals": *[0-9]+/"numDecimals": 7/' "$SETTINGS_JSON"
  curl -fsS "${AUTH[@]}" \
    -X PUT \
    -H 'Content-Type: application/json' \
    --data-binary "@$SETTINGS_JSON" \
    "$GEOSERVER_URL/rest/settings" >/dev/null
fi
rm -f "$SETTINGS_JSON"

echo "Ensuring workspace '$WORKSPACE' exists..."
if ! curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE.json" >/dev/null 2>&1; then
  curl -fsS "${AUTH[@]}" \
    -X POST \
    -H 'Content-Type: application/json' \
    -d "{\"workspace\":{\"name\":\"$WORKSPACE\"}}" \
    "$GEOSERVER_URL/rest/workspaces" >/dev/null
fi

for OLD_STORE in lines stations trassenabschnitte "$STORE"; do
  if curl -fsS "${AUTH[@]}" "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$OLD_STORE.json" >/dev/null 2>&1; then
    echo "Removing datastore '$OLD_STORE'..."
    curl -fsS "${AUTH[@]}" \
      -X DELETE \
      "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$OLD_STORE?recurse=true" >/dev/null
  fi
done

docker exec "$GEOSERVER_CONTAINER" mkdir -p "$GEOSERVER_IMPORT_DIR"
docker exec "$GEOSERVER_CONTAINER" rm -f \
  "$GEOSERVER_IMPORT_DIR/lines.gpkg" \
  "$GEOSERVER_IMPORT_DIR/stations.gpkg" \
  "$GEOSERVER_IMPORT_DIR/trassenabschnitte.gpkg"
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

publish_layer () {
  local layer="$1"
  local title="$2"

  echo "Publishing layer '$layer'..."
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
}

publish_layer "lines" "Stadtbahn-Linien"
publish_layer "stations" "Stadtbahn-Stationen"
publish_layer "trassenabschnitte" "Stadtbahn-Trassenabschnitte"

VIEW_JSON="$(mktemp)"
trap 'rm -f "$VIEW_JSON"' EXIT
python3 - "$VIEW_JSON" <<'PY'
import json
import sys

sql = """SELECT
  sl.line_id AS line_id,
  l.name AS line_name,
  l.color AS line_color,
  sl.station_id AS station_id,
  s.name AS station_name,
  sl.station_sequence AS station_sequence,
  s.geom AS geom
FROM station_lines sl
JOIN stations s ON s.station_id = sl.station_id
JOIN lines l ON l.line_id = sl.line_id
ORDER BY sl.line_id, sl.station_sequence"""

body = {
    'featureType': {
        'name': 'station_lines',
        'nativeName': 'station_lines_view',
        'title': 'Stadtbahn-Linien-Stationen',
        'srs': 'EPSG:4326',
        'enabled': True,
        'metadata': {
            'entry': {
                '@key': 'JDBC_VIRTUAL_TABLE',
                'virtualTable': {
                    'name': 'station_lines_view',
                    'sql': sql,
                    'escapeSql': False,
                    'geometry': {
                        'name': 'geom',
                        'type': 'Point',
                        'srid': 4326,
                    },
                },
            },
        },
    },
}

with open(sys.argv[1], 'w', encoding='utf-8') as handle:
    json.dump(body, handle)
PY

echo "Publishing view layer 'station_lines'..."
curl -fsS "${AUTH[@]}" \
  -X POST \
  -H 'Content-Type: application/json' \
  --data-binary "@$VIEW_JSON" \
  "$GEOSERVER_URL/rest/workspaces/$WORKSPACE/datastores/$STORE/featuretypes?recalculate=nativebbox,latlonbbox" >/dev/null

for LAYER in lines stations trassenabschnitte station_lines; do
  WFS_URL="$GEOSERVER_URL/$WORKSPACE/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=$WORKSPACE:$LAYER&outputFormat=application/json"
  if ! curl -fsS "$WFS_URL" >/dev/null; then
    echo "Import finished, but WFS layer '$LAYER' did not respond." >&2
    exit 1
  fi
done

echo "Imported consolidated '$WORKSPACE:$STORE' GeoPackage successfully."
echo "Published layers: lines, stations, trassenabschnitte, station_lines."
echo "Layer 'station_lines' is a SQL view over the relation table."
echo "Tip: if the GeoServer container is recreated, run this script again."
