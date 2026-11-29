#!/usr/bin/env python3
import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIONS = ROOT / 'geodata' / 'stations.geojson'

GERMAN_REPLACEMENTS = {
    'ä': 'ae',
    'ö': 'oe',
    'ü': 'ue',
    'Ä': 'Ae',
    'Ö': 'Oe',
    'Ü': 'Ue',
    'ß': 'ss',
}


def slugify(value):
    value = ''.join(GERMAN_REPLACEMENTS.get(char, char) for char in value)
    value = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode('ascii')
    return re.sub(r'[^a-zA-Z0-9]+', '-', value).strip('-').lower()


def normalize_lines(value):
    return ';'.join(part.strip() for part in re.split(r'[;,]', value) if part.strip())


def main():
    parser = argparse.ArgumentParser(description='Add a station to geodata/stations.geojson.')
    parser.add_argument('name', help='Station name, for example "Dreiecksplatz"')
    parser.add_argument('lat', type=float, help='Latitude in EPSG:4326')
    parser.add_argument('lng', type=float, help='Longitude in EPSG:4326')
    parser.add_argument('lines', help='Semicolon-separated line ids, for example "1;2;4"')
    args = parser.parse_args()

    if not -90 <= args.lat <= 90:
        sys.exit('Latitude must be between -90 and 90.')
    if not -180 <= args.lng <= 180:
        sys.exit('Longitude must be between -180 and 180.')

    station_id = slugify(args.name)
    if not station_id:
        sys.exit('Could not derive a station_id from the name.')

    with STATIONS.open(encoding='utf-8') as handle:
        data = json.load(handle)

    if any(feature['properties'].get('station_id') == station_id for feature in data['features']):
        sys.exit(f'Station already exists: {station_id}')

    lines = normalize_lines(args.lines)

    data['features'].append({
        'type': 'Feature',
        'properties': {
            'station_id': station_id,
            'name': args.name,
            'lines': lines,
        },
        'geometry': {
            'type': 'Point',
            'coordinates': [args.lng, args.lat],
        },
    })

    with STATIONS.open('w', encoding='utf-8') as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write('\n')

    print(f'Added {args.name} ({station_id}) at [{args.lng}, {args.lat}] for lines {lines}.')
    print('Run ./scripts/import-stadtbahn-gpkg.sh to rebuild and publish the GeoPackage.')


if __name__ == '__main__':
    main()
