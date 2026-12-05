import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { ArrivalPostcard } from '../components/ArrivalPostcard';
import { TABS, type Tab } from '../components/BottomNav';
import { Icon } from '../components/Icon';
import { LongPressButton } from '../components/LongPressButton';
import { RestScene } from '../components/RestScene';
import { Sheet } from '../components/Sheet';
import { TagChip } from '../components/TagChip';
import { TravelMap } from '../components/TravelMap';
import { TravelTicker } from '../components/TravelTicker';
import { WeatherChip } from '../components/WeatherChip';
import { ACHIEVEMENT_CONTEXT } from '../data/achievementContext';
import { SEASON_LABELS } from '../data/auras';
import { souvenirById } from '../data/souvenirData';
import { capitalLabel, capitalName, positionLatLon, ROUTE, seasonAtTravel } from '../data/world';
import { db } from '../db/db';
import { useArrivalPostcards } from '../hooks/useArrivalPostcards';
import { useActiveSet, useEquippedAura, useEquippedFrame } from '../hooks/useAuras';
import { useLoginStreaks } from '../hooks/useLoginStreaks';
import { useNow } from '../hooks/useNow';
import { useAchievements } from '../hooks/useRecords';
import { useTodaySessions } from '../hooks/useTodaySessions';
import { useTravelState } from '../hooks/useTravelState';
import { useWallet } from '../hooks/useWallet';
import { useLastWeather, useWeatherUpdater } from '../hooks/useWeather';
import { useWeekTotalMs } from '../hooks/useWeekTotalMs';
import { sessionBeans } from '../lib/beans';
import { crossingsDuring } from '../lib/crossings';
import { formatClock, formatDuration, formatKm, formatLocalTime, formatTime } from '../lib/format';
import { pickupItems } from '../lib/gacha';
import { distanceKmOfDay, totalMsOfDay } from '../lib/history';
import { liveLoginStatus } from '../lib/login';
import { weekRankStatus } from '../lib/rank';
import { safely } from '../lib/safely';
import {
  activeMsAt,
  currentPauseMs,
  currentPauseStartAt,
  finishSession,
  isPaused,
  remainingMsAt,
  shouldRecord,
  timeAtActiveMs,
  type ActiveSession,
} from '../lib/session';
import { beansForSouvenirKind } from '../lib/souvenir';
import { prepareSound } from '../lib/sound';
import { tagDisplay } from '../lib/tags';
import { setItemNames } from '../lib/sets';
import type { TickerEvent, TickerSet, TickerState } from '../lib/ticker';
import { dayKeyOf } from '../lib/time';
import { activeMsForDistanceKm, arrivalEtaAt, liveTravel, minutesToArrival } from '../lib/travel';
import { SKY_LABELS, skyPhaseAt, WEATHER_LABELS, weatherCategory } from '../lib/weather';
import { withViewTransition } from '../lib/viewTransition';
import { useTimerStore } from '../store/timerStore';

/** 表示を描き直す間隔。秒の表示がなめらかに切り替わるよう、1秒より短くする（計算は毎回時刻の差から行う） */
const DISPLAY_REFRESH_MS = 250;
const MINUTE_MS = 60 * 1000;

interface Props {
  session: ActiveSession;
  /** メニューからほかの画面へ行く */
  onNavigate: (tab: Tab) => void;
}

/**
 * 作業中の画面（SPEC §13・DESIGN.md §4.3）：地図を画面いっぱいに広げ、上に「メニュー」「作業中」・天気の札を重ねる。
 * 下のパネルに、タイマー・次の首都まであと何分・進み具合・豆と距離・「休憩」「長押しで終了」。一番下に旅だより。
 * 休憩中は、地図のかわりにカフェの画面（SPEC §4.3・DESIGN.md §4.4）。
 * 首都に着いた瞬間には、入国カード（ハガキ）を出す（SPEC §14.2・DESIGN.md §5.1）。
 */
export function WorkingScreen({ session, onNavigate }: Props) {
  const now = useNow(DISPLAY_REFRESH_MS);
  // 重い集計（今週の合計）は1分ごとに計算し直す
  const minuteNow = Math.floor(now / MINUTE_MS) * MINUTE_MS;
  const saved = useTravelState();
  const todayRecords = useTodaySessions(now);
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const wallet = useWallet();
  const aura = useEquippedAura();
  const frame = useEquippedFrame();
  const itemSet = useActiveSet();
  const streaks = useLoginStreaks(now);
  const weekMs = useWeekTotalMs(minuteNow, session);
  const achievementsView = useAchievements();
  const tagsById = useMemo(() => new Map((tags ?? []).map((t) => [t.id!, t])), [tags]);
  const [menuOpen, setMenuOpen] = useState(false);

  const paused = isPaused(session);
  const activeMs = activeMsAt(session, now);
  const remainingMs = remainingMsAt(session, now);
  const tag = tagDisplay(session.tagId, session.tagNameSnapshot, tagsById);
  const isCountdown = session.mode === 'countdown';
  const willRecord = shouldRecord(Math.floor(activeMs / 1000));

  // 旅の様子：保存してある進み具合に、このセッションの分を足したもの（保存は終了したときだけ）
  const live = saved ? liveTravel(saved, ROUTE, activeMs) : undefined;
  const position = live?.position;

  // 天気：作業開始時・15分ごとに、いまいる場所の天気を取る。首都に着いたら、その首都の天気を取ってハガキを出す（SPEC §12）
  const weather = useLastWeather();
  useWeatherUpdater({
    now,
    sessionStartAt: session.startAt,
    point: position ? positionLatLon(position) : undefined,
    paused,
    last: weather,
  });
  const postcards = useArrivalPostcards(session, live, now);
  const sky = weather ? skyPhaseAt(now, weather) : 'day';
  const weatherCat = weather ? weatherCategory(weather.weatherCode) : null;

  // この作業でたまっている豆（終了したときに入る。1分未満で終えると記録しないので、豆も入らない）
  const pendingBeans =
    live && saved && willRecord
      ? sessionBeans({
          prevTotalKm: saved.totalKm,
          newTotalKm: live.state.totalKm,
          arrivals: live.arrivals.length,
          souvenir: postcards.souvenirBeans,
        }).total
      : 0;

  // 今日の作業時間と移動距離（このセッションの分も含める）
  const record = finishSession(session, now);
  const todayKey = dayKeyOf(now);
  let todayMs: number | undefined;
  let todayKm: number | undefined;
  if (todayRecords && live) {
    const all = [...todayRecords, { ...record, distanceKm: live.sessionKm }];
    todayMs = totalMsOfDay(all, todayKey);
    todayKm = distanceKmOfDay(all, todayKey);
  }

  // 旅だよりのできごと：着いた首都・おみやげ・赤道や日付変更線（DESIGN.md §6.3）
  const tickerEvents: TickerEvent[] = [];
  for (const { row, kind } of postcards.all) {
    tickerEvents.push({ id: `arr:${row.key}`, at: row.at, kind: 'arrival', place: capitalLabel(row.capitalId) });
    if (row.souvenir && kind) {
      const found = row.souvenir.souvenirId ? souvenirById(row.souvenir.souvenirId) : undefined;
      tickerEvents.push({
        id: `souv:${row.key}`,
        // 着いた知らせのあとに出す
        at: row.at + 1,
        kind: 'souvenir',
        name: found?.name ?? null,
        star: row.souvenir.star,
        result: kind,
        beans: beansForSouvenirKind(kind),
      });
    }
  }
  if (saved && live) {
    crossingsDuring(saved, ROUTE, live.sessionKm, ACHIEVEMENT_CONTEXT.crossingPoints).forEach((crossing, index) => {
      tickerEvents.push({
        id: `cross:${session.startAt}:${index}`,
        at: timeAtActiveMs(record, activeMsForDistanceKm(crossing.kmIntoAdvance)),
        kind: 'crossing',
        line: crossing.kind,
      });
    });
  }

  // 旅だよりの「いまの状態」
  const season = saved ? seasonAtTravel(saved, activeMs, new Date(minuteNow)) : null;
  const pickup = season ? pickupItems(season) : [];
  const nearId = position ? (position.fraction < 0.5 ? position.fromId : position.toId) : null;
  const todayArrivals = postcards.all.filter(({ row }) => dayKeyOf(row.at) === todayKey).length;
  const recentAchievements = useMemo(() => {
    if (!achievementsView) return [];
    return achievementsView.defs.flatMap((def) => {
      const at = achievementsView.status.get(def.id)?.achievedAt;
      return typeof at === 'number' ? [{ id: def.id, name: def.name, at }] : [];
    });
  }, [achievementsView]);
  // おそろい中の組（DESIGN-UPDATE-3 §2.3）。読み込み中は undefined
  const tickerSet: TickerSet | null | undefined =
    itemSet === undefined ? undefined : itemSet && { setId: itemSet.id, name: itemSet.name, ...setItemNames(itemSet) };
  const tickerState: TickerState = {
    paused,
    next: position
      ? {
          name: capitalName(position.toId),
          minutes: minutesToArrival(position.remainingKm),
          eta: formatTime(arrivalEtaAt(now, position.remainingKm)),
        }
      : null,
    local:
      weather && weatherCat && nearId
        ? {
            place: capitalName(nearId),
            weather: WEATHER_LABELS[weatherCat],
            temperatureC: weather.temperatureC,
            time: formatLocalTime(now, weather.utcOffsetSec),
            sky: SKY_LABELS[sky],
          }
        : null,
    today: todayMs !== undefined && todayKm !== undefined ? { duration: formatDuration(todayMs), km: formatKm(todayKm) } : null,
    week: weekMs !== undefined ? weekRankStatus(weekMs) : null,
    gacha: wallet ? { beans: wallet.beans, cost: GAME_CONFIG.gacha.cost } : null,
    login: streaks && todayMs !== undefined ? liveLoginStatus(streaks, todayMs, todayArrivals) : null,
    season: season && pickup.length > 0 ? { label: SEASON_LABELS[season], names: pickup.map((item) => item.name) } : null,
    progress: live ? { index: live.state.fromIndex + 1, total: ROUTE.segments.length } : null,
    set: tickerSet ?? null,
    achievements: recentAchievements,
  };

  async function handleRestOrResume() {
    prepareSound();
    await safely(() => (paused ? useTimerStore.getState().resume() : useTimerStore.getState().pause()));
  }

  async function handleFinish() {
    await safely(() => useTimerStore.getState().finish());
  }

  function toggleMenu(open: boolean) {
    withViewTransition(() => setMenuOpen(open));
  }

  const clock = isCountdown && remainingMs !== null ? formatClock(remainingMs, 'ceil') : formatClock(activeMs);
  const percent = position ? Math.floor(position.fraction * 100) : 0;

  return (
    <section className={paused ? 'screen working is-paused' : 'screen working'}>
      <div className="working-stage">
        {paused ? (
          <RestScene restMs={currentPauseMs(session, now)} startedAt={currentPauseStartAt(session) ?? now} />
        ) : live ? (
          <TravelMap position={live.position} aura={aura ?? null} frame={frame ?? null} sky={sky} weather={weatherCat} />
        ) : (
          <div className="travel-map is-empty">…</div>
        )}

        <div className="working-top">
          <div className="working-top-left">
            <button type="button" className="overlay-chip" onClick={() => toggleMenu(true)}>
              <Icon name="menu" size={18} />
              メニュー
            </button>
            <span className={paused ? 'live-badge is-paused' : 'live-badge'}>{paused ? '休憩中' : '作業中'}</span>
          </div>
          <WeatherChip weather={weather} now={now} />
        </div>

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
      </div>

      <div className="working-panel">
        <div className="working-timer-row">
          <div className="timer-display" aria-live="off">
            {clock}
          </div>
          <div className="working-timer-side">
            <span className="working-timer-caption">{isCountdown ? '残り' : '経過'}</span>
            {tag ? <TagChip tag={tag} /> : <span className="working-no-tag">タグなし</span>}
            {session.memo && <span className="working-memo">{session.memo}</span>}
          </div>
        </div>

        {position && (
          <>
            <div className="working-next">
              <span className="working-next-main">
                {capitalName(position.toId)}まで あと <strong className="working-next-min">{minutesToArrival(position.remainingKm)}</strong>分
              </span>
              <span className="working-next-eta">
                {paused ? '休憩中は進みません' : `到着 ${formatTime(arrivalEtaAt(now, position.remainingKm))}`}
              </span>
            </div>
            <div
              className="working-progress"
              role="progressbar"
              aria-label="次の首都までの進み具合"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div className="working-progress-bar" style={{ width: `${position.fraction * 100}%` }} />
            </div>
            <div className="working-progress-text">
              {percent}% ・ 残り{formatKm(position.remainingKm, 'ceil')}
            </div>
          </>
        )}

        <div className="working-stats">
          <span>
            豆 {wallet ? wallet.beans.toLocaleString() : '…'}
            {pendingBeans > 0 && (
              <span className="working-stats-plus">
                <span className="sr-only">、この作業でたまっている豆</span> ＋{pendingBeans}
              </span>
            )}
          </span>
          <span aria-hidden="true">・</span>
          <span>今日 {todayKm === undefined ? '…' : formatKm(todayKm)}</span>
          <span aria-hidden="true">・</span>
          <span>累計 {live ? formatKm(live.state.totalKm) : '…'}</span>
        </div>

        <div className="working-buttons">
          <button
            type="button"
            className={paused ? 'btn btn-primary btn-block' : 'btn btn-panel btn-block'}
            onClick={handleRestOrResume}
          >
            <Icon name={paused ? 'play' : 'pause'} size={18} />
            {paused ? '再開' : '休憩'}
          </button>
          <LongPressButton
            className="btn btn-outline-gold btn-block"
            onComplete={() => void handleFinish()}
            hint={
              willRecord
                ? '長押しで終了します'
                : `長押しで終了します（${GAME_CONFIG.minSessionSec / 60}分未満は記録されません）`
            }
          >
            長押しで終了
          </LongPressButton>
        </div>
      </div>

      <TravelTicker
        sessionStartAt={session.startAt}
        state={tickerState}
        events={tickerEvents}
        weather={weather}
        set={tickerSet}
        ready={live !== undefined && todayRecords !== undefined && wallet !== undefined}
      />

      {menuOpen && (
        <Sheet title="メニュー" onClose={() => toggleMenu(false)} className="menu-sheet">
          <div className="menu-grid">
            {TABS.filter((t) => t.id !== 'home').map((t) => (
              <button key={t.id} type="button" className="menu-item" onClick={() => onNavigate(t.id)}>
                <Icon name={t.icon} />
                {t.label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </section>
  );
}
