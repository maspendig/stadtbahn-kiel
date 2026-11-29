#!/usr/bin/env python3
import json
import math
import os
import sqlite3
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT_DIR / 'geodata'
GEOPACKAGE = SOURCE_DIR / 'stadtbahn.gpkg'
GDAL_IMAGE = 'ghcr.io/osgeo/gdal:alpine-small-latest'
MAX_DISTANCE_TO_LINE_M = 100.0

LAYERS = [
    ('lines.geojson', 'lines'),
    ('stations.geojson', 'stations'),
    ('trassenabschnitte.geojson', 'trassenabschnitte'),
]


def haversine_m(a, b):
    radius = 6371008.8
    lon1, lat1 = map(math.radians, a)
    lon2, lat2 = map(math.radians, b)
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(h))


def to_local(lon, lat, origin_lat):
    return lon * 111320.0 * math.cos(math.radians(origin_lat)), lat * 110574.0


def nearest_measure(point, coordinates):
    lon, lat = point
    best_distance = math.inf
    best_measure = 0.0
    cumulative = 0.0

    for start, end in zip(coordinates, coordinates[1:]):
        origin_lat = (start[1] + end[1]) / 2
        ax, ay = to_local(start[0], start[1], origin_lat)
        bx, by = to_local(end[0], end[1], origin_lat)
        px, py = to_local(lon, lat, origin_lat)

        vx = bx - ax
        vy = by - ay
        wx = px - ax
        wy = py - ay
        denominator = vx * vx + vy * vy
        t = 0.0 if denominator == 0 else max(0.0, min(1.0, (wx * vx + wy * vy) / denominator))

        closest = (
            start[0] + t * (end[0] - start[0]),
            start[1] + t * (end[1] - start[1]),
        )
        distance = haversine_m(point, closest)
        segment_length = haversine_m(start, end)

        if distance < best_distance:
            best_distance = distance
            best_measure = cumulative + t * segment_length

        cumulative += segment_length

    return best_measure, best_distance


def parse_lines(value):
    if value is None:
        return []
    if isinstance(value, list):
        return [str(entry).strip() for entry in value if str(entry).strip()]
    return [entry.strip() for entry in str(value).split(';') if entry.strip()]


def build_station_lines():
    lines = json.loads((SOURCE_DIR / 'lines.geojson').read_text(encoding='utf-8'))
    stations = json.loads((SOURCE_DIR / 'stations.geojson').read_text(encoding='utf-8'))
    rows = []

    for line_feature in lines['features']:
        line_properties = line_feature['properties']
        line_id = str(line_properties['line_id'])
        coordinates = line_feature['geometry']['coordinates']
        served = []

        for station_feature in stations['features']:
            properties = station_feature['properties']
            if line_id not in parse_lines(properties.get('lines')):
                continue

            station_id = str(properties['station_id'])
            station_name = str(properties['name'])
            measure, distance = nearest_measure(
                station_feature['geometry']['coordinates'],
                coordinates,
            )

            if distance > MAX_DISTANCE_TO_LINE_M:
                raise SystemExit(
                    f'{station_name} is {distance:.1f} m from line {line_id}; '
                    f'limit is {MAX_DISTANCE_TO_LINE_M:.0f} m'
                )

            served.append((measure, station_id))

        served.sort()

        for sequence, (_, station_id) in enumerate(served, start=1):
            rows.append((line_id, station_id, sequence))

    return rows


def run_ogr (source, layer, update):
    command = [
        'docker', 'run', '--rm',
        '--user', f'{os.getuid()}:{os.getgid()}',
        '-v', f'{SOURCE_DIR}:/data',
        GDAL_IMAGE,
        'ogr2ogr',
    ]

    if update:
        command.append('-update')

    command.extend([
        '-f', 'GPKG',
        '/data/stadtbahn.gpkg',
        f'/data/{source}',
        '-nln', layer,
        '-a_srs', 'EPSG:4326',
        '-lco', 'GEOMETRY_NAME=geom',
    ])

    subprocess.run(command, check=True)


def create_relation_table(rows):
    connection = sqlite3.connect(GEOPACKAGE)

    try:
        connection.executescript('''
            CREATE TABLE station_lines (
                line_id TEXT NOT NULL,
                station_id TEXT NOT NULL,
                station_sequence INTEGER NOT NULL,
                PRIMARY KEY (line_id, station_sequence),
                UNIQUE (line_id, station_id)
            );

            CREATE UNIQUE INDEX idx_lines_line_id ON lines(line_id);
            CREATE UNIQUE INDEX idx_stations_station_id ON stations(station_id);
        ''')

        connection.executemany(
            'INSERT INTO station_lines (line_id, station_id, station_sequence) VALUES (?, ?, ?)',
            rows,
        )

        connection.execute('''
            INSERT INTO gpkg_contents (
                table_name,
                data_type,
                identifier,
                description,
                last_change,
                min_x,
                min_y,
                max_x,
                max_y,
                srs_id
            ) VALUES (
                'station_lines',
                'attributes',
                'station_lines',
                'Ordered station-to-line relations',
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
                NULL,
                NULL,
                NULL,
                NULL,
                NULL
            )
        ''')

        connection.commit()
    finally:
        connection.close()


def main():
    rows = build_station_lines()
    GEOPACKAGE.unlink(missing_ok=True)

    for source, layer in LAYERS:
        run_ogr(source, layer, update=GEOPACKAGE.exists())

    create_relation_table(rows)
    print(f'Wrote {len(rows)} relation rows to {GEOPACKAGE.relative_to(ROOT_DIR)}')


if __name__ == '__main__':
    main()
