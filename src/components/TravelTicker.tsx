import { useCallback, useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { getTickerSeen, setTickerSeen } from '../db/settings';
import {
  advanceTicker,
  createTickerCursor,
  enqueueEvents,
  setEvent,
  shownEventsOf,
  tickerLines,
  type TickerCursor,
  type TickerEvent,
  type TickerKind,
  type TickerLine,
  type TickerSet,
  type TickerState,
} from '../lib/ticker';
import { WEATHER_LABELS, weatherCategory, type WeatherCategory, type WeatherSnapshot } from '../lib/weather';
import { Icon, type IconName } from './Icon';

/** 文の種類ごとの、頭の小さなアイコン（DESIGN.md §6.1） */
const KIND_ICONS: Record<TickerKind, IconName> = {
  arrival: 'flag',
  souvenir: 'gift',
  crossing: 'globe',
  weather: 'cloud',
  achievement: 'trophy',
  next: 'plane',
  local: 'sun',
  today: 'clock',
  week: 'chart',
  gacha: 'bean',
  login: 'calendar',
  season: 'leaf',
  set: 'sparkle',
  progress: 'pin',
};

/** いま出している文。serial は、同じ文をもう一度出したときにも動きを付け直すための番号 */
interface Shown {
  line: TickerLine;
  serial: number;
}

/**
 * 作業ごとの、旅だよりの進み具合。
 * 作業中にほかの画面へ行って戻っても続きから出せるよう、画面の外（このファイルの中）に置く
 */
interface TickerMemory {
  sessionStartAt: number;
  cursor: TickerCursor;
  /** 出し終えたできごとを、保存から読み込んだか */
  loaded: boolean;
  shown: Shown | null;
  serial: number;
  /** 天気の変化を見るための、前に取った天気（この作業の間に取ったものだけ） */
  baseline: { fetchedAt: number; category: WeatherCategory } | null;
  weatherEvents: TickerEvent[];
  /** 前に見たおそろいの組（おそろいでなければ null。この作業でまだ見ていなければ undefined） */
  setBaseline: string | null | undefined;
  /** この作業の間に、おそろいになったできごと（DESIGN-UPDATE-3 §2.3） */
  setEvents: TickerEvent[];
}

let memory: TickerMemory | null = null;

function memoryOf(sessionStartAt: number): TickerMemory {
  if (!memory || memory.sessionStartAt !== sessionStartAt) {
    memory = {
      sessionStartAt,
      cursor: createTickerCursor(),
      loaded: false,
      shown: null,
      serial: 0,
      baseline: null,
      weatherEvents: [],
      setBaseline: undefined,
      setEvents: [],
    };
  }
  return memory;
}

interface Props {
  /** どの作業か（作業を始めた時刻） */
  sessionStartAt: number;
  /** いまの状態（数字は、切り替えのたびにこの値から文を作り直す） */
  state: TickerState;
  /** この作業で起きたできごと（到着・おみやげ・赤道や日付変更線） */
  events: ReadonlyArray<TickerEvent>;
  /** いま出している天気（分類が変わったら「天気が変わりました」のできごとにする） */
  weather: WeatherSnapshot | null | undefined;
  /** いまのおそろいの組（おそろいでなければ null、装備・キャラの読み込み中は undefined）。おそろいになったら、できごとにする */
  set: TickerSet | null | undefined;
  /** 旅の進み具合・今日の記録を読み込み終えたか（読み込み中に、欠けた文から出し始めないため） */
  ready: boolean;
}

/**
 * 旅だよりの帯（DESIGN.md §6）：作業中・休憩中の画面の一番下に、1行の知らせを約5秒ごとに切り替えて出す。
 * 新しいできごとが起きたら、すぐにその文にして2回分続けて出す（文の頭に NEW）。
 * アプリが裏に回っている間は切り替えず、戻ったら、その間に起きたできごとから順に出す。
 * 文の作り方と順番は src/lib/ticker.ts（画面から切り離した関数）
 */
export function TravelTicker({ sessionStartAt, state, events, weather, set, ready }: Props) {
  const mem = memoryOf(sessionStartAt);
  const [loaded, setLoaded] = useState(mem.loaded);
  const [shown, setShown] = useState<Shown | null>(mem.shown);
  const [weatherCount, setWeatherCount] = useState(mem.weatherEvents.length);
  const [setCount, setSetCount] = useState(mem.setEvents.length);

  // 切り替えのときに、いちばん新しい状態から文を作るため
  const stateRef = useRef(state);
  stateRef.current = state;
  const allEvents = [...events, ...mem.weatherEvents, ...mem.setEvents];
  const eventsRef = useRef(allEvents);
  eventsRef.current = allEvents;
  const eventsKey = allEvents.map((e) => e.id).join('|');

  const advance = useCallback(() => {
    const m = memoryOf(sessionStartAt);
    const lists = tickerLines(stateRef.current, shownEventsOf(m.cursor, eventsRef.current), Date.now());
    const step = advanceTicker(m.cursor, lists);
    m.cursor = step.cursor;
    if (!step.line) return;
    m.serial += 1;
    m.shown = { line: step.line, serial: m.serial };
    setShown(m.shown);
  }, [sessionStartAt]);

  // 約5秒ごとに切り替える（裏に回っている間は切り替えない）。すぐに切り替えたときは、そこから数え直す
  const timer = useRef<number | undefined>(undefined);
  const restart = useCallback(() => {
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      if (document.visibilityState === 'visible') advance();
    }, GAME_CONFIG.ticker.intervalSec * 1000);
  }, [advance]);
  useEffect(() => () => window.clearInterval(timer.current), []);

  // 出し終えたできごとを読み込む（開き直したときに、前に出したものを NEW で出し直さないため）
  useEffect(() => {
    if (memoryOf(sessionStartAt).loaded) return;
    let cancelled = false;
    getTickerSeen(sessionStartAt)
      .catch((error: unknown) => {
        console.error(error);
        return [] as string[];
      })
      .then((ids) => {
        if (cancelled) return;
        const m = memoryOf(sessionStartAt);
        m.cursor = { ...m.cursor, seenIds: [...new Set([...m.cursor.seenIds, ...ids])] };
        m.loaded = true;
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStartAt]);

  // 天気を取り直して、分類が前と変わったら、できごとにする（この作業の間に取った天気どうしで比べる）
  const fetchedAt = weather?.fetchedAt;
  const code = weather?.weatherCode;
  useEffect(() => {
    if (fetchedAt === undefined || code === undefined || fetchedAt < sessionStartAt) return;
    const category = weatherCategory(code);
    if (!category) return;
    const m = memoryOf(sessionStartAt);
    const base = m.baseline;
    if (base && base.fetchedAt === fetchedAt) return;
    if (base && base.category !== category) {
      m.weatherEvents = [
        ...m.weatherEvents,
        { id: `weather:${fetchedAt}`, at: fetchedAt, kind: 'weather', from: WEATHER_LABELS[base.category], to: WEATHER_LABELS[category] },
      ];
      setWeatherCount(m.weatherEvents.length);
    }
    m.baseline = { fetchedAt, category };
  }, [fetchedAt, code, sessionStartAt]);

  // おそろいの組が変わって、おそろいになったら、できごとにする（作業を始めたときに、もうおそろいだったときは出さない）
  const setRef = useRef(set);
  setRef.current = set;
  const setKey = set === undefined ? undefined : (set?.setId ?? null);
  useEffect(() => {
    const current = setRef.current;
    if (current === undefined) return;
    const m = memoryOf(sessionStartAt);
    const event = setEvent(m.setBaseline, current, Date.now());
    m.setBaseline = current ? current.setId : null;
    if (event) {
      m.setEvents = [...m.setEvents, event];
      setSetCount(m.setEvents.length);
    }
  }, [setKey, sessionStartAt]);

  // できごとを受け取る。新しいものがあれば、すぐにその文にする。最初に出すときも、すぐに1つ出す
  useEffect(() => {
    if (!loaded || !ready) return;
    const m = memoryOf(sessionStartAt);
    const before = m.cursor.seenIds.length;
    m.cursor = enqueueEvents(m.cursor, eventsRef.current);
    const added = m.cursor.seenIds.length > before;
    if (added) setTickerSeen(sessionStartAt, m.cursor.seenIds).catch((error: unknown) => console.error(error));
    if ((added || !m.shown) && document.visibilityState === 'visible') advance();
    restart();
  }, [loaded, ready, eventsKey, weatherCount, setCount, sessionStartAt, advance, restart]);

  // 裏から戻ったら、その間に起きたできごとを先に出す
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (memoryOf(sessionStartAt).cursor.queue.length > 0) advance();
      restart();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [sessionStartAt, advance, restart]);

  return (
    <section className="ticker" aria-label="旅だより">
      <span className="ticker-label">旅だより</span>
      <div className="ticker-window">
        {shown && (
          <p key={shown.serial} className={shown.line.isNew ? 'ticker-line is-new' : 'ticker-line'}>
            <Icon name={KIND_ICONS[shown.line.kind]} size={14} />
            {shown.line.isNew && <span className="ticker-new">NEW</span>}
            <span className="ticker-text">{shown.line.text}</span>
          </p>
        )}
      </div>
    </section>
  );
}
