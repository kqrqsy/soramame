import { LoginCard } from '../components/LoginCard';
import { TravelCard } from '../components/TravelCard';
import { useLoginStreaks } from '../hooks/useLoginStreaks';
import { useNow } from '../hooks/useNow';
import { useTodayTotalMs } from '../hooks/useTodayTotalMs';
import { useTravelState } from '../hooks/useTravelState';
import { formatDuration } from '../lib/format';

/** 日付が変わったことに気づくための、描き直しの間隔 */
const REFRESH_MS = 60 * 1000;

interface Props {
  onStart: () => void;
}

/** ホーム画面（作業していないとき） */
export function HomeScreen({ onStart }: Props) {
  const now = useNow(REFRESH_MS);
  const todayMs = useTodayTotalMs(now, null);
  const travel = useTravelState();
  const streaks = useLoginStreaks(now);

  return (
    <section className="screen home">
      <div className="hero">
        <img className="hero-icon" src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={72} height={72} />
        <h1 className="hero-title">そらまめ</h1>
      </div>

      <TravelCard state={travel} />

      <div className="home-grid">
        <div className="card today-card">
          <div className="card-label">今日の作業時間</div>
          <div className="today-value">{todayMs === undefined ? '…' : formatDuration(todayMs)}</div>
          <div className="card-note">朝4:00で日付が変わります</div>
        </div>
        <LoginCard streaks={streaks} />
      </div>

      <button type="button" className="btn btn-primary btn-large btn-block" onClick={onStart}>
        作業開始
      </button>
    </section>
  );
}
