import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { ArrivalPostcard } from '../components/ArrivalPostcard';
import { Icon } from '../components/Icon';
import { RestScene } from '../components/RestScene';
import { TagChip } from '../components/TagChip';
import { TravelMap } from '../components/TravelMap';
import { WeatherLine } from '../components/WeatherLine';
import { positionLatLon, ROUTE, segmentLabel } from '../data/world';
import { db } from '../db/db';
import { useArrivalPostcards } from '../hooks/useArrivalPostcards';
import { useEquippedAura } from '../hooks/useAuras';
import { useNow } from '../hooks/useNow';
import { useTodaySessions } from '../hooks/useTodaySessions';
import { useTravelState } from '../hooks/useTravelState';
import { useWallet } from '../hooks/useWallet';
import { useLastWeather, useWeatherUpdater } from '../hooks/useWeather';
import { sessionBeans } from '../lib/beans';
import { formatClock, formatDuration, formatKm, formatTime } from '../lib/format';
import { distanceKmOfDay, totalMsOfDay } from '../lib/history';
import { safely } from '../lib/safely';
import {
  activeMsAt,
  countdownFinishAt,
  currentPauseMs,
  finishSession,
  isPaused,
  remainingMsAt,
  shouldRecord,
  type ActiveSession,
} from '../lib/session';
import { prepareSound } from '../lib/sound';
import { tagDisplay } from '../lib/tags';
import { dayKeyOf } from '../lib/time';
import { arrivalEtaAt, liveTravel, minutesToArrival } from '../lib/travel';
import { skyPhaseAt, weatherCategory } from '../lib/weather';
import { useTimerStore } from '../store/timerStore';

/** 表示を描き直す間隔。秒の表示がなめらかに切り替わるよう、1秒より短くする（計算は毎回時刻の差から行う） */
const DISPLAY_REFRESH_MS = 250;

/**
 * 作業中の画面：地図・現在地・天気と現地時刻・到着まであと何分・タイマー（SPEC §13）。休憩中はカフェの画面（SPEC §4.3）。
 * 首都に着いた瞬間には、地図の上にハガキを出す（SPEC §14.2）。
 */
export function WorkingScreen({ session }: { session: ActiveSession }) {
  const now = useNow(DISPLAY_REFRESH_MS);
  const saved = useTravelState();
  const todayRecords = useTodaySessions(now);
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const wallet = useWallet();
  const aura = useEquippedAura();
  const tagsById = useMemo(() => new Map((tags ?? []).map((t) => [t.id!, t])), [tags]);

  const paused = isPaused(session);
  const activeMs = activeMsAt(session, now);
  const remainingMs = remainingMsAt(session, now);
  const finishAt = countdownFinishAt(session);
  const tag = tagDisplay(session.tagId, session.tagNameSnapshot, tagsById);
  const isCountdown = session.mode === 'countdown';
  const plannedMin = session.plannedSec !== null ? session.plannedSec / 60 : null;

  // 旅の様子：保存してある進み具合に、このセッションの分を足したもの（保存は終了したときだけ）
  const live = saved ? liveTravel(saved, ROUTE, activeMs) : undefined;

  // 天気：作業開始時・15分ごとに、いまいる場所の天気を取る。首都に着いたら、その首都の天気を取ってハガキを出す（SPEC §12）
  const weather = useLastWeather();
  useWeatherUpdater({
    now,
    sessionStartAt: session.startAt,
    point: live ? positionLatLon(live.position) : undefined,
    paused,
    last: weather,
  });
  const postcards = useArrivalPostcards(session, live, now);
  const sky = weather ? skyPhaseAt(now, weather) : 'day';
  const weatherCat = weather ? weatherCategory(weather.weatherCode) : null;

  // この作業でたまっている豆（終了したときに入る。1分未満で終えると記録しないので、豆も入らない）
  const pendingBeans =
    live && saved && shouldRecord(Math.floor(activeMs / 1000))
      ? sessionBeans({
          prevTotalKm: saved.totalKm,
          newTotalKm: live.state.totalKm,
          arrivals: live.arrivals.length,
          souvenir: postcards.souvenirBeans,
        }).total
      : 0;

  // 今日の作業時間と移動距離（このセッションの分も含める）
  let todayMs: number | undefined;
  let todayKm: number | undefined;
  if (todayRecords && live) {
    const current = { ...finishSession(session, now), distanceKm: live.sessionKm };
    const all = [...todayRecords, current];
    const todayKey = dayKeyOf(now);
    todayMs = totalMsOfDay(all, todayKey);
    todayKm = distanceKmOfDay(all, todayKey);
  }

  async function handleRestOrResume() {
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
        {paused && <span className="status-badge">休憩中</span>}
        <span className="spacer" />
        <span className="bean-chip">
          <Icon name="bean" size={16} />
          <span className="sr-only">持っている豆</span>
          {wallet ? `${wallet.beans.toLocaleString()}粒` : '…'}
          {pendingBeans > 0 && (
            <span className="bean-pending">
              <span className="sr-only">、この作業でたまっている豆</span>+{pendingBeans}
            </span>
          )}
        </span>
      </div>

      <div className="card map-card">
        {paused ? (
          <RestScene restMs={currentPauseMs(session, now)} />
        ) : live ? (
          <TravelMap position={live.position} aura={aura ?? null} sky={sky} weather={weatherCat} />
        ) : (
          <div className="travel-map is-empty">…</div>
        )}

        {postcards.current && (
          <ArrivalPostcard
            arrival={postcards.current}
            souvenir={postcards.currentSouvenir}
            visit={postcards.currentVisit}
            remaining={postcards.remaining}
            onClose={postcards.close}
            onCloseAll={postcards.closeAll}
          />
        )}

        <div className="travel-status">
          <div className="travel-now">{live ? segmentLabel(live.position) : '…'}</div>
          <WeatherLine weather={weather} now={now} />
          {live &&
            (paused ? (
              <div className="travel-eta">休憩中は進みません</div>
            ) : (
              <div className="travel-eta">
                <span>
                  到着まで <strong>あと{minutesToArrival(live.position.remainingKm)}分</strong>
                </span>
                <span className="travel-eta-time">到着予想 {formatTime(arrivalEtaAt(now, live.position.remainingKm))}</span>
              </div>
            ))}
        </div>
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
        <button type="button" className="btn btn-primary btn-large btn-block" onClick={handleRestOrResume}>
          <Icon name={paused ? 'play' : 'pause'} />
          {paused ? '再開' : '休憩'}
        </button>
        <button type="button" className="btn btn-secondary btn-block" onClick={handleFinish}>
          <Icon name="stop" size={18} />
          終了
        </button>
      </div>

      <dl className="today-stats">
        <div>
          <dt>今日の作業</dt>
          <dd>{todayMs === undefined ? '…' : formatDuration(todayMs)}</dd>
        </div>
        <div>
          <dt>今日の移動</dt>
          <dd>{todayKm === undefined ? '…' : formatKm(todayKm)}</dd>
        </div>
        <div>
          <dt>累計の移動</dt>
          <dd>{live ? formatKm(live.state.totalKm) : '…'}</dd>
        </div>
      </dl>
    </section>
  );
}
