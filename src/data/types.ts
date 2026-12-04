/**
 * 国・首都データ（countries.json）とルートデータ（route.json）の形。
 * 開発用スクリプト（scripts/）からも使うため、このファイルはほかのファイルを読み込まない。
 */

/** 首都（旅で訪れる地点） */
export interface CapitalData {
  /** 首都のID（例：kr-seoul）。記録やスタンプで使うので、一度決めたら変えない */
  id: string;
  /** 表示名（外務省の表記） */
  nameJa: string;
  /** 外務省の基礎データの首都欄に書かれていた文字（確認用）。首都欄がないときは null */
  mofaText: string | null;
  /** 緯度（北緯がプラス） */
  lat: number;
  /** 経度（東経がプラス） */
  lon: number;
  /** 座標の出典 */
  coordSource: { name: string; url: string; placeName: string };
  /** 出典を確認できたか。false のものはアプリに出さない */
  verified: boolean;
  note?: string;
}

/** 国 */
export interface CountryData {
  /** 国コード（ISO 3166-1 の2文字） */
  code: string;
  /** 国名（外務省の表記） */
  nameJa: string;
  /** 正式名称（外務省の表記） */
  officialNameJa: string | null;
  /** 地域（外務省の表記）。外務省の地域ページに載っていない日本は null */
  region: string | null;
  /** 国名・首都名・地域の出典 */
  source: { url: string | null; updated: string | null; checkedAt: string; note?: string };
  /** 出典を確認できたか。false のものはアプリに出さない */
  verified: boolean;
  capitals: CapitalData[];
}

export interface CountriesFile {
  description: string;
  sources: {
    /** 外務省「国・地域」の入り口のページ */
    regionIndexUrl: string;
    /** 外務省の地域ページ（国の一覧と地域の出典）と、その更新日 */
    regionLists: Array<{ region: string; url: string; updated: string }>;
    coordinates: { name: string; license: string; licenseUrl: string };
  };
  countries: CountryData[];
}

/** ルートの1区間（stops[i] から stops[i+1] へ。最後の区間は出発地へ戻る） */
export interface RouteSegment {
  from: string;
  to: string;
  /** 大圏距離（km） */
  km: number;
  /** 赤道を通るか */
  crossesEquator: boolean;
  /** 180度経線を通るか */
  crossesAntimeridian: boolean;
}

/** 周回ルート（SPEC §5.2） */
export interface RouteFile {
  /** ルートのID。ルートを作り直したら変える */
  id: string;
  description: string;
  /** 首都IDの並び。stops[0] が出発地（東京） */
  stops: string[];
  /** segments[i] は stops[i] から次の首都への区間 */
  segments: RouteSegment[];
  /** 1周の距離（km） */
  totalKm: number;
}
