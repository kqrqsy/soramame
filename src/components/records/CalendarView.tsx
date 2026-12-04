import { useState } from 'react';
import { GAME_CONFIG } from '../../config/gameConfig';
import { useNow } from '../../hooks/useNow';
import { useAllSessions, useDailyTotals } from '../../hooks/useRecords';
import { formatDayLabel, formatDuration, formatMonthLabel } from '../../lib/format';
import { heatmapLevel, periodTotalMs, workedDays } from '../../lib/stats';
import { addMonths, dayKeyOf, monthDayKeys, monthKeyOf, weekdayOfKey } from '../../lib/time';

const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];

/** 日付が変わったことに気づくための、描き直しの間隔 */
const REFRESH_MS = 60 * 1000;

/** 色の段階の説明（凡例）。境目は gameConfig の heatmapHours */
function legendLabels(): string[] {
  const hours = GAME_CONFIG.heatmapHours;
  return [
    'なし',
    `${hours[0]}時間未満`,
    ...hours.slice(0, -1).map((h, i) => `${h}〜${hours[i + 1]}時間`),
    `${hours[hours.length - 1]}時間以上`,
  ];
}

/**
 * カレンダーのヒートマップ（SPEC §15）：日ごとの作業時間で色の濃さを変える。
 * 週は月曜から始まる（週の区切りが月曜4:00のため）。日を押すと、その日の時間が出る。
 */
export function CalendarView() {
  const now = useNow(REFRESH_MS);
  const sessions = useAllSessions();
  const daily = useDailyTotals(sessions);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  if (!daily) return <p className="card-note">読み込み中…</p>;

  const todayKey = dayKeyOf(now);
  const monthKey = addMonths(monthKeyOf(todayKey), offset);
  const firstMonth = monthKeyOf([...daily.keys()].sort()[0] ?? todayKey);
  const days = monthDayKeys(monthKey);
  const leading = (weekdayOfKey(days[0]!) + 6) % 7;
  const total = periodTotalMs(daily, { kind: 'month', key: monthKey });
  const worked = workedDays(daily, { kind: 'month', key: monthKey });
  const current = selected && selected.startsWith(monthKey) ? selected : null;
  const labels = legendLabels();

  const move = (n: number) => {
    setOffset(offset + n);
    setSelected(null);
  };

  return (
    <div className="card calendar-card">
      <div className="period-nav">
        <button type="button" className="period-nav-btn" onClick={() => move(-1)} disabled={monthKey <= firstMonth} aria-label="前の月">
          ‹
        </button>
        <span className="period-nav-label">{formatMonthLabel(monthKey)}</span>
        <button type="button" className="period-nav-btn" onClick={() => move(1)} disabled={offset >= 0} aria-label="次の月">
          ›
        </button>
      </div>
      <p className="card-note calendar-summary">
        合計 {formatDuration(total)}・作業した日 {worked}日
      </p>

      <div className="calendar-grid" role="group" aria-label={`${formatMonthLabel(monthKey)}の日ごとの作業時間`}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="calendar-weekday" aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: leading }, (_, i) => (
          <span key={`blank-${i}`} className="calendar-blank" />
        ))}
        {days.map((key) => {
          const ms = daily.get(key) ?? 0;
          const level = heatmapLevel(ms);
          const future = key > todayKey;
          const classes = ['calendar-day', `level-${level}`];
          if (key === todayKey) classes.push('is-today');
          if (key === current) classes.push('is-selected');
          if (future) classes.push('is-future');
          return (
            <button
              key={key}
              type="button"
              className={classes.join(' ')}
              disabled={future}
              aria-label={`${formatDayLabel(key)} ${formatDuration(ms)}`}
              aria-pressed={key === current}
              onClick={() => setSelected(key === current ? null : key)}
            >
              {Number(key.slice(8))}
            </button>
          );
        })}
      </div>

      <p className="calendar-readout" aria-live="polite">
        {current ? (
          <>
            <span>{formatDayLabel(current)}</span>
            <strong>{formatDuration(daily.get(current) ?? 0)}</strong>
          </>
        ) : (
          <span className="card-note">日を押すと、その日の作業時間が出ます</span>
        )}
      </p>

      <ul className="calendar-legend" aria-label="色の濃さ">
        {labels.map((label, level) => (
          <li key={label}>
            <span className={`calendar-swatch level-${level}`} />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
