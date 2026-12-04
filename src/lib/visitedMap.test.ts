import type { FeatureCollection } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { describe, expect, it } from 'vitest';
import topologyJson from 'world-atlas/countries-50m.json';
import { capitalById, COUNTRIES } from '../data/world';
import { featureIndexContaining, visitedFeatureIndexes } from './visitedMap';

// アプリと同じ地図のデータ（Natural Earth 1:5000万）
const topology = topologyJson as unknown as Topology;
const shapes = feature(topology, topology.objects.countries as GeometryCollection) as FeatureCollection;

describe('featureIndexContaining（首都の座標が、地図のどの国の形に入るか）', () => {
  it('確認済みの首都は、どれも地図のどこかの国の形に入る（小さな島国も）', () => {
    for (const country of COUNTRIES) {
      for (const capital of country.capitals) {
        expect(featureIndexContaining(shapes.features, capital), capital.id).not.toBeNull();
      }
    }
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
