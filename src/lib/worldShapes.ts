/**
 * 地図の陸地と国境のデータ（Natural Earth 1:5000万。world-atlas パッケージの TopoJSON）。
 * ファイルが大きい（約0.76MB）ため、アプリ本体とは別のファイルにして、作業中の画面を開いたときに読み込む。
 * 読み込めなくてもアプリは止めない（地図は海と航路だけで描く）。
 */
import type { FeatureCollection, MultiLineString } from 'geojson';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesUrl from 'world-atlas/countries-50m.json?url';

export interface WorldShapes {
  /** 国ごとの形（塗りつぶしに使う） */
  countries: FeatureCollection;
  /** 国と国の境目の線 */
  borders: MultiLineString;
}

let loading: Promise<WorldShapes> | null = null;

/** 地図のデータを読み込む（一度読んだら使い回す。失敗したら次にまた読み直す） */
export function loadWorldShapes(): Promise<WorldShapes> {
  loading ??= fetch(countriesUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`地図のデータを読み込めませんでした（${response.status}）`);
      return response.json() as Promise<Topology>;
    })
    .then((topology) => {
      const countries = topology.objects.countries as GeometryCollection;
      return {
        countries: feature(topology, countries) as FeatureCollection,
        borders: mesh(topology, countries, (a, b) => a !== b),
      };
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
