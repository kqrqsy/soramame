import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { TagChip } from '../components/TagChip';
import { db } from '../db/db';
import { formatDayLabel, formatDuration, formatTime } from '../lib/format';
import { groupByDay, type DayEntry } from '../lib/history';
import { tagDisplay, type Tag } from '../lib/tags';

/** 一時停止の時間は、1分以上のときだけ表示する（「一時停止 0分」と出ないように） */
const MINUTE_MS = 60 * 1000;

/** 履歴一覧（日ごと＝朝4:00区切り、新しい順） */
export function HistoryScreen() {
  const [limit, setLimit] = useState<number>(GAME_CONFIG.history.pageSize);
  const records = useLiveQuery(() => db.sessions.orderBy('startAt').reverse().limit(limit).toArray(), [limit]);
  const totalCount = useLiveQuery(() => db.sessions.count(), []);
  const tags = useLiveQuery(() => db.tags.toArray(), []);

  const groups = useMemo(() => groupByDay(records ?? []), [records]);
  const tagsById = useMemo(() => new Map((tags ?? []).map((t) => [t.id!, t])), [tags]);

  if (!records || !tags) {
    return <section className="screen">読み込み中…</section>;
  }

  return (
    <section className="screen history">
      <h1 className="screen-title">記録</h1>

      {groups.length === 0 && (
        <div className="card empty">
          <p>まだ記録がありません。</p>
          <p>ホームの「作業開始」から始めましょう。</p>
        </div>
      )}

      {groups.map((group) => (
        <div key={group.dayKey} className="day-group">
          <div className="day-header">
            <span className="day-label">{formatDayLabel(group.dayKey)}</span>
            <span className="day-total">{formatDuration(group.totalMs)}</span>
          </div>
          <ul className="entry-list">
            {group.entries.map((entry) => (
              <HistoryEntry key={`${group.dayKey}-${entry.record.id}`} entry={entry} tagsById={tagsById} />
            ))}
          </ul>
        </div>
      ))}

      {totalCount !== undefined && totalCount > records.length && (
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={() => setLimit((n) => n + GAME_CONFIG.history.pageSize)}
        >
          さらに表示
        </button>
      )}
    </section>
  );
}

function HistoryEntry({ entry, tagsById }: { entry: DayEntry; tagsById: ReadonlyMap<number, Tag> }) {
  const { record, ms, split } = entry;
  const tag = tagDisplay(record.tagId, record.tagNameSnapshot, tagsById);
  const pausedMs = record.pauses.reduce((sum, p) => sum + (p.endAt - p.startAt), 0);

  let modeLabel = '計時';
  if (record.mode === 'countdown' && record.plannedSec !== null) {
    const stoppedEarly = record.activeSec < record.plannedSec;
    modeLabel = `カウントダウン ${record.plannedSec / 60}分${stoppedEarly ? '（途中で終了）' : ''}`;
  }

  return (
    <li className="entry">
      <div className="entry-top">
        <span className="entry-time">
          {formatTime(record.startAt)}〜{formatTime(record.endAt)}
        </span>
        <span className="entry-mode">{modeLabel}</span>
      </div>
      <div className="entry-main">
        <span className="entry-duration">{formatDuration(ms)}</span>
        {split && <span className="entry-note">朝4:00で分けて計上</span>}
        {pausedMs >= MINUTE_MS && <span className="entry-note">一時停止 {formatDuration(pausedMs)}</span>}
      </div>
      {(tag || record.memo) && (
        <div className="entry-bottom">
          {tag && <TagChip tag={tag} />}
          {record.memo && <span className="memo">{record.memo}</span>}
        </div>
      )}
    </li>
  );
}
