import { GAME_CONFIG } from '../config/gameConfig';
import { Icon } from '../components/Icon';
import { LoginCard } from '../components/LoginCard';
import { TravelCard } from '../components/TravelCard';
import { characterArtUrl, useCharacters } from '../hooks/useCharacters';
import { useLoginStreaks } from '../hooks/useLoginStreaks';
import { useNow } from '../hooks/useNow';
import { useEquippedTitle } from '../hooks/useRecords';
import { useTodayTotalMs } from '../hooks/useTodayTotalMs';
import { useTravelState } from '../hooks/useTravelState';
import { useWallet } from '../hooks/useWallet';
import { formatDuration } from '../lib/format';

/** 日付が変わったことに気づくための、描き直しの間隔 */
const REFRESH_MS = 60 * 1000;

interface Props {
  onStart: () => void;
  /** オーラの画面を開く */
  onOpenAura: () => void;
}

/** ホーム画面（作業していないとき） */
export function HomeScreen({ onStart, onOpenAura }: Props) {
  const now = useNow(REFRESH_MS);
  const todayMs = useTodayTotalMs(now, null);
  const travel = useTravelState();
  const streaks = useLoginStreaks(now);
  const wallet = useWallet();
  const title = useEquippedTitle();
  const { current, loaded } = useCharacters();
  const cost = GAME_CONFIG.gacha.cost;

  return (
    <section className="screen home">
      {/* 使っているキャラ（SPEC §3）と、選んでいる称号（キャラ名の下。SPEC §17）。読み込むまでは場所だけ空けておく */}
      <div className="hero">
        {loaded ? (
          <img
            className={current.id === null ? 'hero-icon' : 'hero-icon is-character'}
            src={characterArtUrl(current, 'icon')}
            alt=""
            width={72}
            height={72}
          />
        ) : (
          <span className="hero-icon-placeholder" />
        )}
        <h1 className="hero-title">{loaded ? current.name : ' '}</h1>
        {title && <p className="hero-badge">{title}</p>}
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

      <button type="button" className="card bean-card" onClick={onOpenAura}>
        <span className="bean-card-icon">
          <Icon name="bean" />
        </span>
        <span className="bean-card-main">
          <span className="card-label">持っている豆</span>
          <span className="bean-card-value">{wallet ? `${wallet.beans.toLocaleString()}粒` : '…'}</span>
        </span>
        <span className="bean-card-hint">
          {wallet && (wallet.beans >= cost ? 'ガチャが引けます' : `ガチャまであと${cost - wallet.beans}粒`)}
        </span>
      </button>

      <button type="button" className="btn btn-primary btn-large btn-block" onClick={onStart}>
        作業開始
      </button>
    </section>
  );
}
