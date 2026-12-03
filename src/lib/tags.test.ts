import { describe, expect, it } from 'vitest';
import { tagDisplay, validateTagName, visibleTags, type Tag } from './tags';

const tags: Tag[] = [
  { id: 1, name: '勉強', color: '#4a9fd8', order: 0, deletedAt: null },
  { id: 2, name: '研究', color: '#7cb85c', order: 2, deletedAt: null },
  { id: 3, name: '読書', color: '#f0a83c', order: 1, deletedAt: null },
  { id: 4, name: '英語', color: '#e8735a', order: 3, deletedAt: 1700000000000 },
  { id: 5, name: 'Math', color: '#6c7fd8', order: 4, deletedAt: null },
];

describe('validateTagName（タグ名のチェック）', () => {
  it('新しい名前なら問題なし', () => {
    expect(validateTagName('筋トレ', tags)).toBeNull();
  });

  it('空や空白だけの名前はだめ', () => {
    expect(validateTagName('', tags)).toBe('empty');
    expect(validateTagName('　 ', tags)).toBe('empty');
  });

  it('長すぎる名前はだめ（20文字まで）', () => {
    expect(validateTagName('あ'.repeat(20), tags)).toBeNull();
    expect(validateTagName('あ'.repeat(21), tags)).toBe('tooLong');
  });

  it('同じ名前のタグは作れない', () => {
    expect(validateTagName('勉強', tags)).toBe('duplicate');
  });

  it('前後の空白を除いて比べる', () => {
    expect(validateTagName(' 勉強 ', tags)).toBe('duplicate');
  });

  it('全角・半角や大文字・小文字の違いだけの名前も同じとみなす', () => {
    expect(validateTagName('ｍａｔｈ', tags)).toBe('duplicate');
  });

  it('削除したタグと同じ名前は使える', () => {
    expect(validateTagName('英語', tags)).toBeNull();
  });

  it('名前を変えるとき、自分自身とは比べない', () => {
    expect(validateTagName('勉強', tags, 1)).toBeNull();
    expect(validateTagName('研究', tags, 1)).toBe('duplicate');
  });
});

describe('visibleTags（選択肢に出すタグ）', () => {
  it('削除したタグを除き、並び順のとおりに並べる', () => {
    expect(visibleTags(tags).map((t) => t.name)).toEqual(['勉強', '読書', '研究', 'Math']);
  });
});

describe('tagDisplay（記録に表示するタグ）', () => {
  const byId = new Map(tags.map((t) => [t.id!, t]));

  it('タグなしの記録は null', () => {
    expect(tagDisplay(null, null, byId)).toBeNull();
  });

  it('今あるタグは、今の名前と色で表示する（名前を変えたら新しい名前になる）', () => {
    expect(tagDisplay(1, '昔の名前', byId)).toEqual({ name: '勉強', color: '#4a9fd8', deleted: false });
  });

  it('削除したタグは、記録したときの名前で表示する', () => {
    expect(tagDisplay(4, 'えいご', byId)).toEqual({ name: 'えいご', color: null, deleted: true });
  });

  it('見つからないタグも、記録したときの名前で表示する', () => {
    expect(tagDisplay(99, '消えたタグ', byId)).toEqual({ name: '消えたタグ', color: null, deleted: true });
  });
});
