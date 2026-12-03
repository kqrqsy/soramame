/**
 * 端末の中にデータを保存するデータベース（IndexedDB を Dexie で使う。SPEC §19）
 * テーブル（表）を増やすときは、version(2) のように番号を上げて追加する。
 */
import Dexie, { type EntityTable } from 'dexie';
import { GAME_CONFIG } from '../config/gameConfig';
import type { CountdownPreset } from '../lib/presets';
import type { ActiveSession, SessionRecord } from '../lib/session';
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
