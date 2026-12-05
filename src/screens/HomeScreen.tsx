import { useLiveQuery } from 'dexie-react-hooks';
import { GAME_CONFIG } from '../config/gameConfig';
import { FrameOverlay } from '../components/FrameArt';
import { TravelCard } from '../components/TravelCard';
import { db } from '../db/db';
import { getLastStart } from '../db/settings';
import { useActiveSet, useEquippedFrame } from '../hooks/useAuras';
import { characterArtUrl, useCharacters } from '../hooks/useCharacters';
import { useLoginStreaks } from '../hooks/useLoginStreaks';
import { useNow } from '../hooks/useNow';
import { useEquippedTitle } from '../hooks/useRecords';
import { useTodayTotalMs } from '../hooks/useTodayTotalMs';
import { useTravelState } from '../hooks/useTravelState';
import { useWallet } from '../hooks/useWallet';
import { useWeekTotalMs } from '../hooks/useWeekTotalMs';
import { visibleFrame } from '../lib/equip';
import { formatDuration } from '../lib/format';
import { lastStartLabel, quickStartOptions } from '../lib/quickStart';
import { weekRankStatus } from '../lib/rank';
import { safely } from '../lib/safely';
import { prepareSound } from '../lib/sound';
import { visibleTags } from '../lib/tags';
import { useTimerStore } from '../store/timerStore';

/** 日付が変わったことに気づくための、描き直しの間隔 */
const REFRESH_MS = 60 * 1000;

interface Props {
  /** 作業開始のシートを開く */
  onStart: () => void;
  /** オーラの画面を開く */
  onOpenAura: () => void;
}

/** ホーム画面（作業していないとき。DESIGN.md §4.1） */
export function HomeScreen({ onStart, onOpenAura }: Props) {
  const now = useNow(REFRESH_MS);
  const todayMs = useTodayTotalMs(now, null);
  const weekMs = useWeekTotalMs(now, null);
  const travel = useTravelState();
  const streaks = useLoginStreaks(now);
  const wallet = useWallet();
  const title = useEquippedTitle();
  const { current, loaded } = useCharacters();
  // アイコン枠（そらまめのときは付けない。DESIGN-UPDATE-2 §4.1）
  const equippedFrame = useEquippedFrame();
  const frame = loaded ? visibleFrame(equippedFrame?.id ?? null, current.id) : null;
  // おそろい中の組（称号の下に小さく金色で出す。DESIGN-UPDATE-3 §2.3）
  const itemSet = useActiveSet();
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  // 読み込み中は undefined、まだ一度も作業していなければ null
  const lastStart = useLiveQuery(() => getLastStart(), []);
  const cost = GAME_CONFIG.gacha.cost;
  const beans = wallet?.beans ?? 0;
  const week = weekMs === undefined ? undefined : weekRankStatus(weekMs);

  async function handleQuickStart() {
    if (!lastStart || !tags) return;
    // iPhone で終了の音を鳴らせるよう、ボタンを押したこの時に音の準備をする
    prepareSound();
    await safely(() => useTimerStore.getState().start(quickStartOptions(lastStart, visibleTags(tags))));
  }

  return (
    <section className="screen home">
      {/* 使っているキャラ（SPEC §3）と、選んでいる称号（SPEC §17）、連続ログイン */}
      <header className="home-head">
        {loaded ? (
          <span className={frame ? 'home-icon-wrap is-framed' : 'home-icon-wrap'}>
            <img draggable={false} className="home-icon" src={characterArtUrl(current, 'icon')} alt="" width={40} height={40} />
            {frame && <FrameOverlay frame={frame} />}
          </span>
        ) : (
          <span className="home-icon" />
        )}
        <div className="home-head-text">
          <h1 className="home-name">{loaded ? current.name : ' '}</h1>
          {title && <p className="home-title">{title}</p>}
          {itemSet && <p className="home-set">{itemSet.name}中</p>}
        </div>
        {streaks && <span className="streak-pill">連続 {streaks.current}日</span>}
      </header>

      <TravelCard state={travel} />

      <div className="home-tiles">
        <div className="tile">
          <div className="tile-label">
            今日の作業
            {streaks?.todayDone && <span className="login-dot" role="img" aria-label="今日はログイン済み" />}
          </div>
          <div className="tile-value display">{todayMs === undefined ? '…' : formatDuration(todayMs)}</div>
        </div>

        <div className="tile">
          <div className="tile-label">今週</div>
          <div className="tile-value display">{week ? week.label : '…'}</div>
          {week && <div className="tile-sub">{week.next ? `${week.next.label}まで あと${week.next.hours}時間` : 'いちばん上の段位'}</div>}
        </div>

        <button type="button" className="tile tile-button" onClick={onOpenAura}>
          <span className="tile-label">豆</span>
          <span className="tile-value display">{wallet ? `${beans.toLocaleString()}粒` : '…'}</span>
          {wallet && (
            <>
              <span className="meter" aria-hidden="true">
                <span className="meter-fill" style={{ width: `${Math.min(1, beans / cost) * 100}%` }} />
              </span>
              <span className="tile-sub">{beans >= cost ? 'ガチャが引けます' : `ガチャまで ${cost - beans}粒`}</span>
            </>
          )}
        </button>

        <div className="tile">
          <div className="tile-label">連続ログイン</div>
          <div className="tile-value display">{streaks ? `${streaks.current}日` : '…'}</div>
          {streaks && <div className="tile-sub">最長 {streaks.longest}日</div>}
        </div>
      </div>

      {lastStart && tags ? (
        <button type="button" className="btn btn-primary btn-large btn-block quick-start" onClick={() => void handleQuickStart()}>
          <span className="quick-start-main">前回と同じで開始</span>
          <span className="quick-start-sub">{lastStartLabel(lastStart, visibleTags(tags))}</span>
        </button>
      ) : (
        <button type="button" className="btn btn-primary btn-large btn-block" onClick={onStart} disabled={lastStart === undefined}>
          作業開始
        </button>
      )}
      {lastStart && (
        <button type="button" className="btn btn-text home-change" onClick={onStart}>
          設定を変えて開始
        </button>
      )}
    </section>
  );
}
