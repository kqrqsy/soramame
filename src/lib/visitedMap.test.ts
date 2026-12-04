import type { FeatureCollection } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { describe, expect, it } from 'vitest';
import topologyJson from 'world-atlas/countries-50m.json';
import { capitalById, COUNTRIES, MAP_SHAPE_OVERRIDES } from '../data/world';
import { featureIndexContaining, featureIndexForPlace, visitedFeatureIndexes } from './visitedMap';

// アプリと同じ地図のデータ（Natural Earth 1:5000万）
const topology = topologyJson as unknown as Topology;
const shapes = feature(topology, topology.objects.countries as GeometryCollection) as FeatureCollection;

describe('featureIndexContaining（首都の座標が、地図のどの国の形に入るか）', () => {
  it('確認済みの首都は、どれも地図のどこかの国の形に入るか、すぐ近くにある（地図にない国を除く）', () => {
    for (const country of COUNTRIES) {
      for (const capital of country.capitals) {
        if (capital.id === 'tv-funafuti') continue; // ツバルは地図のデータ（1:5000万）に形がない
        expect(featureIndexContaining(shapes.features, capital), capital.id).not.toBeNull();
      }
    }
  });

  it('海岸の首都は、地図の形の少し外にあっても、その国の形にする', () => {
    const nameOf = (id: string) => {
      const index = featureIndexContaining(shapes.features, capitalById(id)!);
      return index === null ? null : (shapes.features[index]!.properties as { name: string }).name;
    };
    expect(nameOf('se-stockholm')).toBe('Sweden');
    expect(nameOf('dk-copenhagen')).toBe('Denmark');
    expect(nameOf('pt-lisbon')).toBe('Portugal');
    expect(nameOf('mc-monaco')).toBe('Monaco');
    expect(nameOf('gm-banjul')).toBe('Gambia');
    expect(nameOf('lb-beirut')).toBe('Lebanon');
    expect(nameOf('bh-manama')).toBe('Bahrain');
    expect(nameOf('ki-tarawa')).toBe('Kiribati');
    expect(nameOf('fj-suva')).toBe('Fiji');
    expect(nameOf('vc-kingstown')).toBe('St. Vin. and Gren.');
  });

  it('名前で指定した首都は、座標ではなく、その名前の形にする（エルサレム・ニコシア・バチカン）', () => {
    const nameOf = (id: string) => {
      const index = featureIndexForPlace(shapes.features, capitalById(id)!, MAP_SHAPE_OVERRIDES);
      return index === null ? null : (shapes.features[index]!.properties as { name: string }).name;
    };
    expect(nameOf('il-jerusalem')).toBe('Israel');
    expect(nameOf('cy-nicosia')).toBe('Cyprus');
    expect(nameOf('va-vatican-city')).toBe('Vatican');
    // 指定していない首都は、座標で選ぶ
    expect(nameOf('kr-seoul')).toBe('South Korea');
  });

  it('名前で指定する首都は、どれもアプリのデータにあり、指定した名前の形が地図のデータにある', () => {
    const names = new Set(shapes.features.map((f) => (f.properties as { name: string }).name));
    for (const [id, name] of Object.entries(MAP_SHAPE_OVERRIDES)) {
      expect(capitalById(id), id).toBeDefined();
      expect(names.has(name), name).toBe(true);
    }
  });

  it('地図に形がない国（ツバル）は null', () => {
    expect(featureIndexContaining(shapes.features, capitalById('tv-funafuti')!)).toBeNull();
  });

  it('違う国の首都は、違う形に入る', () => {
    const tokyo = featureIndexContaining(shapes.features, capitalById('jp-tokyo')!);
    const seoul = featureIndexContaining(shapes.features, capitalById('kr-seoul')!);
    expect(tokyo).not.toBe(seoul);
  });

  it('海の上なら null', () => {
    expect(featureIndexContaining(shapes.features, { lat: 0, lon: -140 })).toBeNull();
  });
});

describe('visitedFeatureIndexes（訪れた国の形）', () => {
  it('同じ国に何回着いても1つ', () => {
    const seoul = capitalById('kr-seoul')!;
    expect(visitedFeatureIndexes(shapes.features, [seoul, seoul]).size).toBe(1);
  });

  it('着いた首都の国の形だけを返す', () => {
    const points = [capitalById('kr-seoul')!, capitalById('th-bangkok')!];
    const visited = visitedFeatureIndexes(shapes.features, points);
    expect(visited.size).toBe(2);
    expect(visited.has(featureIndexContaining(shapes.features, capitalById('jp-tokyo')!)!)).toBe(false);
  });
});
