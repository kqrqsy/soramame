import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { GAME_CONFIG } from '../../config/gameConfig';
import { capitalLabel } from '../../data/world';
import { db } from '../../db/db';
import { formatDayLabel, formatDuration, formatKm, formatTime } from '../../lib/format';
import { distanceKmOfDay, groupByDay, type DayEntry, type DayGroup } from '../../lib/history';
import type { PostcardRecord } from '../../lib/postcard';
import type { SessionArrival } from '../../lib/session';
import { tagDisplay, type Tag } from '../../lib/tags';
import { dayKeyOf } from '../../lib/time';
import { PostcardArt } from '../PostcardArt';
import { SouvenirLine } from '../SouvenirLine';
import { TagChip } from '../TagChip';

/** 休憩（一時停止）の時間は、1分以上のときだけ表示する（「休憩 0分」と出ないように） */
const MINUTE_MS = 60 * 1000;

/**
 * 旅日記（SPEC §15）：日ごと（朝4:00区切り）に、作業時間・タグ・一言メモ・着いた首都・ハガキをまとめて出す。
 * フェーズ1の履歴一覧も、ここにまとめた。新しい日から順に、記録を100件ずつ読み込む。
 */
export function DiaryView() {
  const [limit, setLimit] = useState<number>(GAME_CONFIG.history.pageSize);
  const records = useLiveQuery(() => db.sessions.orderBy('startAt').reverse().limit(limit).toArray(), [limit]);
  const totalCount = useLiveQuery(() => db.sessions.count(), []);
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  // 読み込んだ記録の中でいちばん古い作業より後のハガキだけを読む
  const oldestStartAt = records && records.length > 0 ? records[records.length - 1]!.startAt : null;
  const postcards = useLiveQuery(
    () => (oldestStartAt === null ? [] : db.postcards.where('at').aboveOrEqual(oldestStartAt).toArray()),
    [oldestStartAt],
  );

  const groups = useMemo(() => groupByDay(records ?? []), [records]);
  const tagsById = useMemo(() => new Map((tags ?? []).map((t) => [t.id!, t])), [tags]);
  const postcardsByDay = useMemo(() => {
    const map = new Map<string, PostcardRecord[]>();
    for (const card of [...(postcards ?? [])].sort((a, b) => a.at - b.at)) {
      const key = dayKeyOf(card.at);
      map.set(key, [...(map.get(key) ?? []), card]);
    }
    return map;
  }, [postcards]);

  if (!records || !tags || !postcards) {
    return <p className="card-note">読み込み中…</p>;
  }

  return (
    <div className="diary">
      {groups.length === 0 && (
        <div className="card empty">
          <p>まだ記録がありません。</p>
          <p>ホームの「作業開始」から始めましょう。</p>
        </div>
      )}

      {groups.map((group) => (
        <DiaryDay key={group.dayKey} group={group} tagsById={tagsById} postcards={postcardsByDay.get(group.dayKey) ?? []} />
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
    </div>
  );
}

/** 1日分の旅日記 */
function DiaryDay({
  group,
  tagsById,
  postcards,
}: {
  group: DayGroup;
  tagsById: ReadonlyMap<number, Tag>;
  postcards: PostcardRecord[];
}) {
  const records = group.entries.map((entry) => entry.record);
  const distanceKm = distanceKmOfDay(records, group.dayKey);
  // この日に着いた首都（4:00をまたぐ作業の到着は、着いた時刻の日に出す）
  const arrivals: SessionArrival[] = records
    .flatMap((record) => record.arrivals ?? [])
    .filter((arrival) => dayKeyOf(arrival.at) === group.dayKey)
    .sort((a, b) => a.at - b.at);

  return (
    <div className="day-group">
      <div className="day-header">
        <span className="day-label">{formatDayLabel(group.dayKey)}</span>
        <span className="day-total">{formatDuration(group.totalMs)}</span>
      </div>
      {distanceKm >= 0.5 && <p className="day-travel">旅 {formatKm(distanceKm)}</p>}

      <ul className="entry-list">
        {group.entries.map((entry) => (
          <DiaryEntry key={`${group.dayKey}-${entry.record.id}`} entry={entry} tagsById={tagsById} />
        ))}
      </ul>

      {arrivals.length > 0 && (
        <div className="diary-arrivals">
          <p className="diary-section-title">着いた首都</p>
          <ul className="diary-arrival-list">
            {arrivals.map((arrival) => (
              <li key={`${arrival.capitalId}-${arrival.at}`} className="diary-arrival">
                <span className="arrival-head">
                  <span className="arrival-time">{formatTime(arrival.at)}</span>
                  {capitalLabel(arrival.capitalId)}
                </span>
                {arrival.souvenir && <SouvenirLine souvenir={arrival.souvenir} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      {postcards.length > 0 && (
        <ul className="diary-postcards" aria-label="この日のハガキ">
          {postcards.map((card) => (
            <li key={card.id} className="diary-postcard">
              <PostcardArt
                capitalId={card.capitalId}
                at={card.at}
                weather={card.weather}
                loading={card.weatherStatus === 'pending'}
                characterId={card.characterId}
                frameId={card.frameId}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 1回の作業 */
function DiaryEntry({ entry, tagsById }: { entry: DayEntry; tagsById: ReadonlyMap<number, Tag> }) {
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
        {pausedMs >= MINUTE_MS && <span className="entry-note">休憩 {formatDuration(pausedMs)}</span>}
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
