/**
 * 端末の中にデータを保存するデータベース（IndexedDB を Dexie で使う。SPEC §19）
 * テーブル（表）を増やすときは、version(2) のように番号を上げて追加する。
 */
import Dexie, { type EntityTable } from 'dexie';
import { GAME_CONFIG } from '../config/gameConfig';
import type { ArrivalWeather, PostcardRecord } from '../lib/postcard';
import type { CountdownPreset } from '../lib/presets';
import type { RankId } from '../lib/rank';
import type { ActiveSession, SessionRecord } from '../lib/session';
import type { OwnedSouvenirRow, SouvenirDraw } from '../lib/souvenir';
import type { Tag } from '../lib/tags';
import type { TravelState } from '../lib/travel';

/** 実行中のセッションは1件だけなので、いつもこのキーで保存する */
export const ACTIVE_SESSION_KEY = 'current';

export interface ActiveSessionRow extends ActiveSession {
  key: typeof ACTIVE_SESSION_KEY;
}

/** 旅の進み具合も1件だけなので、いつもこのキーで保存する */
export const TRAVEL_KEY = 'current';

export interface TravelRow extends TravelState {
  key: typeof TRAVEL_KEY;
}

/** 豆とかけら（財布）も1件だけなので、いつもこのキーで保存する */
export const WALLET_KEY = 'current';

export interface WalletRow {
  key: typeof WALLET_KEY;
  /** 持っている豆の数 */
  beans: number;
  /** 持っているかけらの数（全レア度共通。SPEC §7.3） */
  fragments: number;
}

/** 持っているオーラ（SPEC §19 auras） */
export interface OwnedAuraRow {
  /** オーラのID（src/data/auras.ts） */
  id: string;
  /** 初めて手に入れた時刻 */
  obtainedAt: number;
  /** 手に入れた回数（かぶりも含む） */
  count: number;
}

/**
 * 作業中に着いた首都（SPEC §19 pendingArrivals）。着いた瞬間にハガキを出し、そのときの天気を覚えておく。
 * 旅を進めて記録するのは作業を終えたときなので、ハガキ（postcards）もそのときに、これをもとに作る。
 */
export interface PendingArrivalRow extends ArrivalWeather {
  /** 「作業を始めた時刻:この作業で何番目に着いたか」 */
  key: string;
  /** どの作業で着いたか（作業を始めた時刻） */
  sessionStartAt: number;
  /** この作業で何番目に着いたか（0から） */
  index: number;
  capitalId: string;
  lap: number;
  /** 着いた時刻 */
  at: number;
  /** ハガキを出し終えたか */
  shown: boolean;
  /** 着いた瞬間に引いたおみやげ（フェーズ6から。作業を終えたときに持ち物に入れる） */
  souvenir?: SouvenirDraw;
}

/** 出し終えた月曜朝のリザルト（SPEC §16.2・§19 weekResults）。同じ週のリザルトを二度出さないために覚えておく */
export interface WeekResultRow {
  /** どの週か（その週の月曜日の日のキー。例：'2026-11-30'） */
  weekKey: string;
  /** 出したときの、その週の作業時間（ミリ秒） */
  ms: number;
  /** 出したときの段位 */
  rank: RankId;
  /** 出した時刻 */
  shownAt: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export class SoramameDB extends Dexie {
  sessions!: EntityTable<SessionRecord, 'id'>;
  tags!: EntityTable<Tag, 'id'>;
  countdownPresets!: EntityTable<CountdownPreset, 'id'>;
  activeSession!: EntityTable<ActiveSessionRow, 'key'>;
  settings!: EntityTable<SettingRow, 'key'>;
  travel!: EntityTable<TravelRow, 'key'>;
  wallet!: EntityTable<WalletRow, 'key'>;
  auras!: EntityTable<OwnedAuraRow, 'id'>;
  postcards!: EntityTable<PostcardRecord, 'id'>;
  pendingArrivals!: EntityTable<PendingArrivalRow, 'key'>;
  souvenirs!: EntityTable<OwnedSouvenirRow, 'id'>;
  weekResults!: EntityTable<WeekResultRow, 'weekKey'>;

  constructor() {
    super('soramame');

    // 書いてあるのは「検索に使う項目」だけ。ほかの項目もそのまま保存される
    this.version(1).stores({
      sessions: '++id, startAt, endAt',
      tags: '++id, order',
      countdownPresets: '++id, order',
      activeSession: 'key',
      settings: 'key',
    });

    // フェーズ2：旅の進み具合を追加（中身は、初めて進むときに東京・0kmで作る）
    this.version(2).stores({
      travel: 'key',
    });

    // フェーズ4：豆とかけら、持っているオーラを追加（豆は0粒から。SPEC §7）
    this.version(3).stores({
      wallet: 'key',
      auras: 'id',
    });

    // フェーズ5：到着ポストカードと、作業中に着いた首都（天気を覚えておく）を追加（SPEC §14.2）
    this.version(4).stores({
      postcards: '++id, at, capitalId, weatherStatus',
      pendingArrivals: 'key, sessionStartAt',
    });

    // フェーズ6：持っているおみやげを追加（SPEC §10。スタンプは記録から計算するので、表は作らない）
    this.version(5).stores({
      souvenirs: 'id',
    });

    // フェーズ7：出し終えた月曜朝のリザルトを追加（SPEC §16.2。実績は記録から計算するので、表は作らない）
    this.version(6).stores({
      weekResults: 'weekKey',
    });

    // データベースを初めて作ったときだけ、見本のタグとプリセットを入れる
    this.on('populate', async (tx) => {
      await tx.table('tags').bulkAdd(
        GAME_CONFIG.defaultTags.map((t, i) => ({ name: t.name, color: t.color, order: i, deletedAt: null })),
      );
      await tx
        .table('countdownPresets')
        .bulkAdd(GAME_CONFIG.countdown.defaultPresetsMin.map((minutes, i) => ({ minutes, order: i })));
    });
  }
}

export const db = new SoramameDB();

/**
 * データが勝手に消されないよう、ブラウザに「消さないで」とお願いする。
 * 断られてもアプリは普通に動く。
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // 対応していないブラウザでは何もしない
  }
}
