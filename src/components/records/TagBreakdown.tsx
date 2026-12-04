import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../../db/db';
import { formatDuration } from '../../lib/format';
import type { SessionRecord } from '../../lib/session';
import { tagTotals, type StatPeriod } from '../../lib/stats';
import { tagDisplay } from '../../lib/tags';

/**
 * タグ別の集計（SPEC §15）。多い順に、タグの名前・時間・割合と、長さで比べる細い棒を出す。
 * 棒の色はタグの色（名前も必ず出すので、色だけで見分けることはない）。タグなし・削除したタグは灰色。
 */
export function TagBreakdown({ sessions, period }: { sessions: SessionRecord[]; period: StatPeriod }) {
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const tagsById = useMemo(() => new Map((tags ?? []).map((t) => [t.id!, t])), [tags]);
  const totals = useMemo(() => tagTotals(sessions, period), [sessions, period]);
  if (!tags) return null;

  const sum = totals.reduce((acc, t) => acc + t.ms, 0);
  const max = Math.max(...totals.map((t) => t.ms), 1);

  return (
    <div className="card stats-card">
      <h2 className="stats-card-title">タグ別</h2>
      {totals.length === 0 ? (
        <p className="card-note">この期間の作業はありません。</p>
      ) : (
        <ul className="tag-bars">
          {totals.map((total) => {
            const tag = tagDisplay(total.tagId, total.tagNameSnapshot, tagsById);
            const share = sum > 0 ? Math.round((total.ms / sum) * 100) : 0;
            return (
              <li key={total.tagId ?? 'none'} className="tag-bar-row">
                <span className="tag-bar-name">
                  <span className="tag-dot" style={{ background: tag?.color ?? undefined }} />
                  {tag ? tag.name : 'タグなし'}
                </span>
                <span className="tag-bar-value">
                  {formatDuration(total.ms)}
                  <span className="tag-bar-share">{share}%</span>
                </span>
                <span className="tag-bar-track" aria-hidden="true">
                  <span
                    className="tag-bar-fill"
                    style={{ width: `${(total.ms / max) * 100}%`, background: tag?.color ?? undefined }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
