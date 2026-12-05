import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import {
  advanceTicker,
  createTickerCursor,
  enqueueEvents,
  eventText,
  routineLines,
  setEvent,
  shownEventsOf,
  tickerLines,
  type TickerEvent,
  type TickerLine,
  type TickerState,
} from './ticker';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 4, 9, 0);

/** いつもの状態（作業中・ログイン済み・熱帯ではない） */
function baseState(overrides: Partial<TickerState> = {}): TickerState {
  return {
    paused: false,
    next: { name: 'ソウル', minutes: 21, eta: '18:21' },
    local: { place: 'ソウル', weather: '晴れ', temperatureC: 15.4, time: '18:01', sky: '夜' },
    today: { duration: '37分', km: '752km' },
    week: { label: 'ブロンズ', next: { label: 'シルバー', hours: 13 } },
    gacha: { beans: 15, cost: 30 },
    login: { todayDone: true, streak: 1, remainingMin: 0 },
    season: { label: '冬', names: ['雪の結晶', '雪の輪'] },
    progress: { index: 2, total: 197 },
    set: null,
    achievements: [],
    ...overrides,
  };
}

const spring = { setId: 'spring', name: '春そろい', aura: '桜', frame: '桜の輪' };

function texts(lines: ReadonlyArray<TickerLine>): string[] {
  return lines.map((l) => l.text);
}

describe('旅だよりの文（DESIGN.md §6.3）', () => {
  it('いつもの文を、表の順番（次の首都まで〜進み具合）で作る', () => {
    expect(texts(routineLines(baseState()))).toEqual([
      'ソウルまで あと21分（到着 18:21）',
      'ソウル付近は 晴れ 15℃・現地 18:01（夜）',
      '今日はここまで 37分・752km',
      '今週は ブロンズ。シルバーまで あと13時間',
      'ガチャまで あと15粒',
      '連続ログイン 1日目',
      'いまは冬。『雪の結晶』『雪の輪』が出やすくなっています',
      'この周は 2か所目 ／ 197か所',
    ]);
  });

  it('休憩中は「休憩中は進みません。ソウルまで あと21分」', () => {
    expect(routineLines(baseState({ paused: true }))[0]?.text).toBe('休憩中は進みません。ソウルまで あと21分');
  });

  it('豆がたまったら「ガチャが引けます」', () => {
    const lines = texts(routineLines(baseState({ gacha: { beans: 42, cost: 30 } })));
    expect(lines).toContain('豆が30粒たまりました。ガチャが引けます');
  });

  it('今日まだログインしていなければ、あと何分でログインかを出す', () => {
    const lines = texts(routineLines(baseState({ login: { todayDone: false, streak: 3, remainingMin: 12 } })));
    expect(lines).toContain('今日はまだログインしていません。あと12分の作業でログイン');
  });

  it('いちばん上の段位なら、次の段位は出さない', () => {
    const lines = texts(routineLines(baseState({ week: { label: 'ダイヤ', next: null } })));
    expect(lines).toContain('今週は ダイヤ。いちばん上の段位です');
  });

  it('熱帯（季節なし）・天気がわからないときは、その文を出さない', () => {
    const lines = texts(routineLines(baseState({ season: null, local: null })));
    expect(lines.some((t) => t.includes('出やすく'))).toBe(false);
    expect(lines.some((t) => t.includes('付近は'))).toBe(false);
    expect(lines).toHaveLength(6);
  });

  it('おそろい中なら、季節の文のあとに「春そろい中：桜 × 桜の輪」を入れる（DESIGN-UPDATE-3 §2.3）', () => {
    const lines = routineLines(baseState({ set: spring }));
    expect(texts(lines).slice(6, 9)).toEqual([
      'いまは冬。『雪の結晶』『雪の輪』が出やすくなっています',
      '春そろい中：桜 × 桜の輪',
      'この周は 2か所目 ／ 197か所',
    ]);
    expect(lines[7]?.kind).toBe('set');
  });

  it('できごとの文', () => {
    const at = NOW;
    expect(eventText({ id: 'a', at, kind: 'arrival', place: 'ソウル（韓国）' })).toBe('ソウル（韓国）に着きました');
    expect(eventText({ id: 'b', at, kind: 'souvenir', name: 'キムチ', star: 2, result: 'new', beans: 0 })).toBe(
      'おみやげ『キムチ』を手に入れました（★2・NEW）',
    );
    expect(eventText({ id: 'c', at, kind: 'souvenir', name: 'キムチ', star: 2, result: 'duplicate', beans: 10 })).toBe(
      '『キムチ』はかぶり。豆＋10',
    );
    expect(eventText({ id: 'd', at, kind: 'souvenir', name: null, star: 1, result: 'notReady', beans: 10 })).toBe(
      'おみやげは準備中。豆＋10',
    );
    expect(eventText({ id: 'e', at, kind: 'crossing', line: 'equator' })).toBe('赤道を越えました');
    expect(eventText({ id: 'f', at, kind: 'crossing', line: 'antimeridian' })).toBe('日付変更線を越えました');
    expect(eventText({ id: 'g', at, kind: 'weather', from: 'くもり', to: '雨' })).toBe('天気が くもり → 雨 に変わりました');
    expect(eventText({ id: 'h', at, kind: 'set', ...spring })).toBe('春そろい！ 桜と桜の輪がおそろいになりました');
  });

  it('実績は、直近7日以内に達成したものだけを、はさむ文にする', () => {
    const state = baseState({
      achievements: [
        { id: 'equator', name: '赤道デビュー', at: NOW - 2 * DAY },
        { id: 'old', name: '昔の実績', at: NOW - (GAME_CONFIG.ticker.recentAchievementDays + 1) * DAY },
      ],
    });
    expect(texts(tickerLines(state, [], NOW).recent)).toEqual(['実績『赤道デビュー』を達成しました']);
  });

  it('出し終えたできごとも、はさむ文に入る（NEW は付けない）', () => {
    const shown: TickerEvent[] = [{ id: 'a', at: NOW, kind: 'arrival', place: 'ソウル（韓国）' }];
    const { recent } = tickerLines(baseState(), shown, NOW);
    expect(recent.map((l) => [l.text, l.isNew])).toEqual([['ソウル（韓国）に着きました', false]]);
  });
});

describe('旅だよりの切り替え（DESIGN.md §6.2）', () => {
  const state = baseState();

  it('できごとがないときは、いつもの文を順番に回す', () => {
    let cursor = createTickerCursor();
    const shown: string[] = [];
    const lists = { routine: routineLines(state), recent: [] };
    for (let i = 0; i < 9; i++) {
      const step = advanceTicker(cursor, lists);
      shown.push(step.line!.text);
      cursor = step.cursor;
    }
    expect(shown.slice(0, 8)).toEqual(texts(lists.routine));
    expect(shown[8]).toBe(lists.routine[0]!.text);
  });

  it('新しいできごとは、すぐに先頭に来て2回続けて出る（NEW 付き）', () => {
    let cursor = createTickerCursor();
    const lists = { routine: routineLines(state), recent: [] };
    cursor = advanceTicker(cursor, lists).cursor;
    cursor = enqueueEvents(cursor, [{ id: 'arr-1', at: NOW, kind: 'arrival', place: 'ソウル（韓国）' }]);
    const first = advanceTicker(cursor, lists);
    const second = advanceTicker(first.cursor, lists);
    const third = advanceTicker(second.cursor, lists);
    expect([first.line?.text, first.line?.isNew]).toEqual(['ソウル（韓国）に着きました', true]);
    expect([second.line?.text, second.line?.isNew]).toEqual(['ソウル（韓国）に着きました', true]);
    expect(GAME_CONFIG.ticker.eventRepeat).toBe(2);
    expect(third.line?.text).not.toBe('ソウル（韓国）に着きました');
  });

  it('同じできごとを2回入れても、1回分しか出さない', () => {
    const event: TickerEvent = { id: 'arr-1', at: NOW, kind: 'arrival', place: 'ソウル（韓国）' };
    const cursor = enqueueEvents(enqueueEvents(createTickerCursor(), [event]), [event]);
    expect(cursor.queue).toHaveLength(1);
  });

  it('閉じている間のできごとは、起きた順に出す', () => {
    const events: TickerEvent[] = [
      { id: 'b', at: NOW + 1000, kind: 'arrival', place: 'アピア（サモア）' },
      { id: 'a', at: NOW, kind: 'crossing', line: 'antimeridian' },
    ];
    let cursor = enqueueEvents(createTickerCursor(), events);
    const lists = { routine: routineLines(state), recent: [] };
    const shown: string[] = [];
    for (let i = 0; i < 4; i++) {
      const step = advanceTicker(cursor, lists);
      shown.push(step.line!.text);
      cursor = step.cursor;
    }
    expect(shown).toEqual(['日付変更線を越えました', '日付変更線を越えました', 'アピア（サモア）に着きました', 'アピア（サモア）に着きました']);
  });

  it('同じ文を続けて2回出さない（いつもの文が同じになったときは、とばす）', () => {
    const lists = {
      routine: [
        { key: 'next', kind: 'next' as const, text: 'A', isNew: false },
        { key: 'today', kind: 'today' as const, text: 'A', isNew: false },
        { key: 'week', kind: 'week' as const, text: 'B', isNew: false },
      ],
      recent: [],
    };
    let cursor = createTickerCursor();
    const shown: string[] = [];
    for (let i = 0; i < 4; i++) {
      const step = advanceTicker(cursor, lists);
      shown.push(step.line!.text);
      cursor = step.cursor;
    }
    for (let i = 1; i < shown.length; i++) expect(shown[i]).not.toBe(shown[i - 1]);
  });

  it('直近の実績・できごとがあれば、いつもの文2つごとに1回はさむ', () => {
    const lists = {
      routine: routineLines(state),
      recent: [{ key: 'ach', kind: 'achievement' as const, text: '実績『赤道デビュー』を達成しました', isNew: false }],
    };
    let cursor = createTickerCursor();
    const shown: string[] = [];
    for (let i = 0; i < 6; i++) {
      const step = advanceTicker(cursor, lists);
      shown.push(step.line!.text);
      cursor = step.cursor;
    }
    expect(GAME_CONFIG.ticker.recentEvery).toBe(2);
    expect(shown[2]).toBe('実績『赤道デビュー』を達成しました');
    expect(shown[5]).toBe('実績『赤道デビュー』を達成しました');
    expect(shown.filter((t) => t.startsWith('実績')).length).toBe(2);
  });

  it('出し終えたできごと＝受け取って、もう順番待ちにないもの', () => {
    const a: TickerEvent = { id: 'a', at: NOW, kind: 'arrival', place: 'ソウル（韓国）' };
    const b: TickerEvent = { id: 'b', at: NOW + 1, kind: 'crossing', line: 'equator' };
    const c: TickerEvent = { id: 'c', at: NOW + 2, kind: 'crossing', line: 'antimeridian' };
    let cursor = enqueueEvents(createTickerCursor(), [a, b]);
    const lists = { routine: routineLines(state), recent: [] };
    // a を2回出し終えると、a だけが「出し終えた」になる（c はまだ受け取っていない）
    cursor = advanceTicker(cursor, lists).cursor;
    expect(shownEventsOf(cursor, [a, b, c])).toEqual([]);
    cursor = advanceTicker(cursor, lists).cursor;
    expect(shownEventsOf(cursor, [a, b, c])).toEqual([a]);
  });

  it('出す文がひとつもなければ null', () => {
    expect(advanceTicker(createTickerCursor(), { routine: [], recent: [] }).line).toBeNull();
  });
});

describe('おそろいになったできごと（DESIGN-UPDATE-3 §2.3）', () => {
  const winter = { setId: 'winter', name: '冬そろい', aura: '雪の結晶', frame: '雪の輪' };

  it('おそろいでなかったところから、おそろいになったら、できごとにする', () => {
    expect(setEvent(null, spring, NOW)).toEqual({ id: `set:spring:${NOW}`, at: NOW, kind: 'set', ...spring });
    expect(setEvent('spring', winter, NOW)).toMatchObject({ kind: 'set', setId: 'winter' });
  });

  it('初めて見たとき（作業を始めたとき・開き直したとき）は、できごとにしない', () => {
    expect(setEvent(undefined, spring, NOW)).toBeNull();
  });

  it('同じ組のまま・おそろいでなくなったときは、できごとにしない', () => {
    expect(setEvent('spring', spring, NOW)).toBeNull();
    expect(setEvent('spring', null, NOW)).toBeNull();
    expect(setEvent(null, null, NOW)).toBeNull();
  });
});
