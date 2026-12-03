import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { Icon } from '../components/Icon';
import { TagChip } from '../components/TagChip';
import { db } from '../db/db';
import { useNow } from '../hooks/useNow';
import { useTodayTotalMs } from '../hooks/useTodayTotalMs';
import { formatClock, formatDuration, formatTime } from '../lib/format';
import { safely } from '../lib/safely';
import {
  activeMsAt,
  countdownFinishAt,
  isPaused,
  remainingMsAt,
  type ActiveSession,
} from '../lib/session';
import { prepareSound } from '../lib/sound';
import { tagDisplay } from '../lib/tags';
import { useTimerStore } from '../store/timerStore';

/** 表示を描き直す間隔。秒の表示がなめらかに切り替わるよう、1秒より短くする */
const DISPLAY_REFRESH_MS = 250;

/** 作業中の画面（フェーズ1では時間の表示と操作だけ。地図はフェーズ3） */
export function WorkingScreen({ session }: { session: ActiveSession }) {
  const now = useNow(DISPLAY_REFRESH_MS);
  const todayMs = useTodayTotalMs(now, session);
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const tagsById = useMemo(() => new Map((tags ?? []).map((t) => [t.id!, t])), [tags]);

  const paused = isPaused(session);
  const activeMs = activeMsAt(session, now);
  const remainingMs = remainingMsAt(session, now);
  const finishAt = countdownFinishAt(session);
  const tag = tagDisplay(session.tagId, session.tagNameSnapshot, tagsById);
  const isCountdown = session.mode === 'countdown';
  const plannedMin = session.plannedSec !== null ? session.plannedSec / 60 : null;

  async function handlePauseOrResume() {
    prepareSound();
    await safely(() => (paused ? useTimerStore.getState().resume() : useTimerStore.getState().pause()));
  }

  async function handleFinish() {
    const willRecord = activeMsAt(session, Date.now()) >= GAME_CONFIG.minSessionSec * 1000;
    const question = willRecord
      ? '作業を終了して、記録しますか？'
      : `まだ${GAME_CONFIG.minSessionSec / 60}分たっていないため、記録されません。終了しますか？`;
    if (!window.confirm(question)) return;
    await safely(() => useTimerStore.getState().finish());
  }

  return (
    <section className="screen working">
      <div className="working-header">
        <span className="mode-label">{isCountdown ? `カウントダウン ${plannedMin}分` : '計時モード'}</span>
        {paused && <span className="status-badge">一時停止中</span>}
      </div>

      <div className={paused ? 'timer-card is-paused' : 'timer-card'}>
        <div className="timer-caption">{isCountdown ? '残り時間' : '経過時間'}</div>
        <div className="timer-display" aria-live="off">
          {isCountdown && remainingMs !== null ? formatClock(remainingMs, 'ceil') : formatClock(activeMs)}
        </div>
        <div className="timer-sub">
          {isCountdown ? (
            <>
              <span>経過 {formatClock(activeMs)}</span>
              <span>{finishAt !== null ? `終了予定 ${formatTime(finishAt)}` : '止まっています'}</span>
            </>
          ) : (
            <span>開始 {formatTime(session.startAt)}</span>
          )}
        </div>
      </div>

      {(tag || session.memo) && (
        <div className="card session-info">
          {tag && <TagChip tag={tag} />}
          {session.memo && <p className="memo">{session.memo}</p>}
        </div>
      )}

      <div className="working-buttons">
        <button type="button" className="btn btn-primary btn-large btn-block" onClick={handlePauseOrResume}>
          <Icon name={paused ? 'play' : 'pause'} />
          {paused ? '再開' : '一時停止'}
        </button>
        <button type="button" className="btn btn-secondary btn-block" onClick={handleFinish}>
          <Icon name="stop" size={18} />
          終了
        </button>
      </div>

      <p className="today-line">今日の作業時間：{todayMs === undefined ? '…' : formatDuration(todayMs)}</p>
    </section>
  );
}
