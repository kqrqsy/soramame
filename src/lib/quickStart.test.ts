import { describe, expect, it } from 'vitest';
import { lastStartFromOptions, lastStartLabel, parseLastStart, quickStartOptions } from './quickStart';
import type { Tag } from './tags';

const study: Tag = { id: 1, name: '勉強', color: '#4a9fd8', order: 0, deletedAt: null };
const reading: Tag = { id: 2, name: '読書', color: '#f0a83c', order: 1, deletedAt: 1_700_000_000_000 };
const tags = [study, reading];

describe('前回の作業の設定（DESIGN.md §4.1 lastStart）', () => {
  it('開始したときの設定から、モード・分・タグを取り出す', () => {
    expect(
      lastStartFromOptions({ mode: 'countdown', plannedSec: 25 * 60, tagId: 1, tagNameSnapshot: '勉強', memo: 'あ' }),
    ).toEqual({ mode: 'countdown', minutes: 25, tagId: 1 });
    expect(lastStartFromOptions({ mode: 'stopwatch', plannedSec: null, tagId: null, tagNameSnapshot: null, memo: '' })).toEqual({
      mode: 'stopwatch',
      minutes: null,
      tagId: null,
    });
  });

  it('保存してあった値を読む。形がおかしければ null（まだ一度も作業していない扱い）', () => {
    expect(parseLastStart({ mode: 'countdown', minutes: 25, tagId: 1 })).toEqual({ mode: 'countdown', minutes: 25, tagId: 1 });
    expect(parseLastStart({ mode: 'stopwatch', minutes: null, tagId: null })).toEqual({ mode: 'stopwatch', minutes: null, tagId: null });
    expect(parseLastStart(undefined)).toBeNull();
    expect(parseLastStart({ mode: 'timer', minutes: 25, tagId: null })).toBeNull();
    expect(parseLastStart({ mode: 'countdown', minutes: null, tagId: null })).toBeNull();
    expect(parseLastStart({ mode: 'countdown', minutes: 0, tagId: null })).toBeNull();
    expect(parseLastStart({ mode: 'countdown', minutes: 9999, tagId: null })).toBeNull();
    expect(parseLastStart({ mode: 'stopwatch', minutes: null, tagId: '1' })).toBeNull();
  });

  it('前回と同じで始めるときの設定。一言メモは空', () => {
    expect(quickStartOptions({ mode: 'countdown', minutes: 25, tagId: 1 }, tags)).toEqual({
      mode: 'countdown',
      plannedSec: 25 * 60,
      tagId: 1,
      tagNameSnapshot: '勉強',
      memo: '',
    });
  });

  it('前回のタグが削除されていたら「タグなし」で始める', () => {
    expect(quickStartOptions({ mode: 'stopwatch', minutes: null, tagId: 2 }, tags)).toEqual({
      mode: 'stopwatch',
      plannedSec: null,
      tagId: null,
      tagNameSnapshot: null,
      memo: '',
    });
    expect(quickStartOptions({ mode: 'stopwatch', minutes: null, tagId: 99 }, tags).tagId).toBeNull();
  });

  it('ボタンの下に出す前回の設定（例：計時 ・ 勉強、カウントダウン 25分 ・ 勉強）', () => {
    expect(lastStartLabel({ mode: 'stopwatch', minutes: null, tagId: 1 }, tags)).toBe('計時 ・ 勉強');
    expect(lastStartLabel({ mode: 'countdown', minutes: 25, tagId: 1 }, tags)).toBe('カウントダウン 25分 ・ 勉強');
    expect(lastStartLabel({ mode: 'countdown', minutes: 50, tagId: 2 }, tags)).toBe('カウントダウン 50分 ・ タグなし');
    expect(lastStartLabel({ mode: 'stopwatch', minutes: null, tagId: null }, tags)).toBe('計時 ・ タグなし');
  });
});
