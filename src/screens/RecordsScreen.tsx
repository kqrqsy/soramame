import { useState } from 'react';
import { AchievementsView } from '../components/records/AchievementsView';
import { CalendarView } from '../components/records/CalendarView';
import { DiaryView } from '../components/records/DiaryView';
import { StatsView } from '../components/records/StatsView';

type RecordsView = 'diary' | 'stats' | 'calendar' | 'achievements';

const VIEWS: Array<{ id: RecordsView; label: string }> = [
  { id: 'diary', label: '旅日記' },
  { id: 'stats', label: '統計' },
  { id: 'calendar', label: 'カレンダー' },
  { id: 'achievements', label: '実績' },
];

/** 記録の画面：旅日記／統計／カレンダー（ヒートマップ）／実績を切り替えて見る（SPEC §15〜§17） */
export function RecordsScreen() {
  const [view, setView] = useState<RecordsView>('diary');
  return (
    <section className="screen records-screen">
      <h1 className="screen-title">記録</h1>
      <div className="segmented records-tabs" role="tablist" aria-label="記録の種類">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={v.id === view}
            className={v.id === view ? 'segment is-selected' : 'segment'}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
      {view === 'diary' && <DiaryView />}
      {view === 'stats' && <StatsView />}
      {view === 'calendar' && <CalendarView />}
      {view === 'achievements' && <AchievementsView />}
    </section>
  );
}
