import { useMemo, useState } from 'react';
import { ROUTE_COUNTRIES } from '../../data/world';
import { useStamps } from '../../hooks/useCollection';
import { useLoginStreaks } from '../../hooks/useLoginStreaks';
import { useNow } from '../../hooks/useNow';
import { useAllSessions, useDailyTotals } from '../../hooks/useRecords';
import { useTravelState } from '../../hooks/useTravelState';
import { formatDayDate, formatDayLabel, formatDuration, formatKm, formatMonthLabel, formatWeekRange } from '../../lib/format';
import { nextRankInfo, rankLabel, rankOf, RANKS } from '../../lib/rank';
import { periodTotalMs, personalBests, workedDays, type StatPeriod } from '../../lib/stats';
import { addDays, addMonths, dayKeyOf, monthDayKeys, monthKeyOf, weekDayKeys, weekKeyOfDay } from '../../lib/time';
import { RankBadge } from '../RankBadge';
import { DayBarChart, type DayBar } from './DayBarChart';
import { TagBreakdown } from './TagBreakdown';

type Kind = StatPeriod['kind'];

const KINDS: Array<{ id: Kind; label: string }> = [
  { id: 'day', label: '日' },
  { id: 'week', label: '週' },
  { id: 'month', label: '月' },
  { id: 'all', label: '累計' },
];

const WEEKDAY_TICKS = ['月', '火', '水', '木', '金', '土', '日'];

/** 日付が変わったことに気づくための、描き直しの間隔 */
const REFRESH_MS = 60 * 1000;

/**
 * 統計（SPEC §15・§16）：日・週・月・累計の作業時間とタグ別の集計。
 * 週では段位（§16.1）、週と月では日ごとの棒グラフも出す。下に自己ベスト（§16.3）・連続ログイン・訪れた国。
 */
export function StatsView() {
  const now = useNow(REFRESH_MS);
  const sessions = useAllSessions();
  const daily = useDailyTotals(sessions);
  const [kind, setKind] = useState<Kind>('week');
  const [offset, setOffset] = useState(0);

  const todayKey = dayKeyOf(now);
  const period: StatPeriod = useMemo(() => {
    switch (kind) {
      case 'day':
        return { kind, key: addDays(todayKey, offset) };
      case 'week':
        return { kind, key: addDays(weekKeyOfDay(todayKey), 7 * offset) };
      case 'month':
        return { kind, key: addMonths(monthKeyOf(todayKey), offset) };
      case 'all':
        return { kind };
    }
  }, [kind, offset, todayKey]);

  if (!sessions || !daily) return <p className="card-note">読み込み中…</p>;

  // いちばん古い記録の日より前へは戻れない
  const firstDay = [...daily.keys()].sort()[0] ?? todayKey;
  let canGoBack = false;
  if (period.kind === 'day') canGoBack = period.key > firstDay;
  if (period.kind === 'week') canGoBack = period.key > weekKeyOfDay(firstDay);
  if (period.kind === 'month') canGoBack = period.key > monthKeyOf(firstDay);

  const total = periodTotalMs(daily, period);
  const days = workedDays(daily, period);

  let title = 'これまでの合計';
  if (period.kind === 'day') title = `${formatDayLabel(period.key)}${offset === 0 ? '（今日）' : ''}`;
  if (period.kind === 'week') title = `${formatWeekRange(period.key)}${offset === 0 ? '（今週）' : ''}`;
  if (period.kind === 'month') title = `${formatMonthLabel(period.key)}${offset === 0 ? '（今月）' : ''}`;

  let bars: DayBar[] = [];
  if (period.kind === 'week') {
    bars = weekDayKeys(period.key).map((key, i) => ({ dayKey: key, tick: WEEKDAY_TICKS[i]!, ms: daily.get(key) ?? 0 }));
  }
  if (period.kind === 'month') {
    bars = monthDayKeys(period.key).map((key) => {
      const d = Number(key.slice(8));
      return { dayKey: key, tick: d === 1 || d % 5 === 0 ? String(d) : '', ms: daily.get(key) ?? 0 };
    });
  }

  return (
    <div className="stats">
      <div className="segmented stats-kinds" role="tablist" aria-label="集計する期間">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="tab"
            aria-selected={k.id === kind}
            className={k.id === kind ? 'segment is-selected' : 'segment'}
            onClick={() => {
              setKind(k.id);
              setOffset(0);
            }}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="card stats-hero">
        {period.kind !== 'all' && (
          <div className="period-nav">
            <button
              type="button"
              className="period-nav-btn"
              onClick={() => setOffset(offset - 1)}
              disabled={!canGoBack}
              aria-label="前へ"
            >
              ‹
            </button>
            <span className="period-nav-label">{title}</span>
            <button
              type="button"
              className="period-nav-btn"
              onClick={() => setOffset(offset + 1)}
              disabled={offset >= 0}
              aria-label="次へ"
            >
              ›
            </button>
          </div>
        )}
        {period.kind === 'all' && <p className="period-nav-label">{title}</p>}

        <p className="stats-total">{formatDuration(total)}</p>
        {period.kind !== 'day' && (
          <p className="card-note">
            作業した日 {days}日{days > 0 && `・1日平均 ${formatDuration(total / days)}`}
          </p>
        )}

        {period.kind === 'week' && <WeekRank weekMs={total} isCurrent={offset === 0} />}
      </div>

      {bars.length > 0 && (
        <div className="card stats-card">
          <h2 className="stats-card-title">日ごとの作業時間</h2>
          <DayBarChart bars={bars} todayKey={todayKey} label={`${title}の日ごとの作業時間`} />
        </div>
      )}

      <TagBreakdown sessions={sessions} period={period} />

      <BestsCard sessions={sessions} />
      <JourneyCard now={now} />
    </div>
  );
}

/** 週の段位と、次の段位まで（SPEC §16.1） */
function WeekRank({ weekMs, isCurrent }: { weekMs: number; isCurrent: boolean }) {
  const next = nextRankInfo(weekMs);
  return (
    <div className="week-rank">
      <div className="week-rank-main">
        <span className="card-label">{isCurrent ? '今週の段位' : 'この週の段位'}</span>
        <RankBadge rank={rankOf(weekMs)} />
      </div>
      {isCurrent && next && (
        <p className="card-note">
          {rankLabel(next.next)}まで あと{formatDuration(Math.ceil(next.remainingMs / 60000) * 60000)}
        </p>
      )}
      <p className="rank-scale">
        {RANKS.map((r, i) => {
          const upper = RANKS[i + 1];
          return (
            <span key={r.id}>
              {r.label} {upper ? `${r.minHours}〜${upper.minHours}時間` : `${r.minHours}時間〜`}
            </span>
          );
        })}
      </p>
    </div>
  );
}

/** 自己ベスト（SPEC §16.3） */
function BestsCard({ sessions }: { sessions: Parameters<typeof personalBests>[0] }) {
  const bests = useMemo(() => personalBests(sessions), [sessions]);
  return (
    <div className="card stats-card">
      <h2 className="stats-card-title">自己ベスト</h2>
      <dl className="stats-list">
        <dt>1回の作業</dt>
        <dd>
          {bests.longestSession ? (
            <>
              {formatDuration(bests.longestSession.ms)}
              <span className="stats-list-sub">{formatDayDate(bests.longestSession.startAt)}</span>
            </>
          ) : (
            'まだ'
          )}
        </dd>
        <dt>1日</dt>
        <dd>
          {bests.bestDay ? (
            <>
              {formatDuration(bests.bestDay.ms)}
              <span className="stats-list-sub">{formatDayLabel(bests.bestDay.key)}</span>
            </>
          ) : (
            'まだ'
          )}
        </dd>
        <dt>1週間</dt>
        <dd>
          {bests.bestWeek ? (
            <>
              {formatDuration(bests.bestWeek.ms)}
              <span className="stats-list-sub">{formatWeekRange(bests.bestWeek.key)}</span>
            </>
          ) : (
            'まだ'
          )}
        </dd>
      </dl>
    </div>
  );
}

/** 連続ログイン・訪れた国・旅の距離 */
function JourneyCard({ now }: { now: number }) {
  const streaks = useLoginStreaks(now);
  const stamps = useStamps();
  const travel = useTravelState();
  const visitedCountries = ROUTE_COUNTRIES.filter((country) => country.capitals.some((c) => stamps?.has(c.id))).length;

  return (
    <div className="card stats-card">
      <h2 className="stats-card-title">旅と継続</h2>
      <dl className="stats-list">
        <dt>連続ログイン</dt>
        <dd>
          {streaks ? `${streaks.current}日` : '…'}
          {streaks && <span className="stats-list-sub">最長 {streaks.longest}日</span>}
        </dd>
        <dt>訪れた国</dt>
        <dd>
          {stamps ? `${visitedCountries}か国` : '…'}
          <span className="stats-list-sub">{ROUTE_COUNTRIES.length}か国のうち</span>
        </dd>
        <dt>旅の距離</dt>
        <dd>{travel ? formatKm(travel.totalKm) : '…'}</dd>
      </dl>
    </div>
  );
}
