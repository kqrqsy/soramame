import { describe, expect, it } from 'vitest';
import { ITEM_SETS } from '../data/sets';
import { activeSet, isSecretSet, pairHintText, setLabel, setOfItem, setPartnerId, setsCompletedBy, visibleSets } from './sets';

const ids = (...list: string[]) => new Set(list);

describe('おそろい中の組（DESIGN-UPDATE-3 §2.2）', () => {
  it('組のオーラと枠を両方とも装備して、そらまめ以外のキャラなら、その組', () => {
    expect(activeSet('cherry-blossoms', 'frame-sakura', 3)?.name).toBe('春そろい');
    expect(activeSet('ofuda', 'frame-barrier-ofuda', 1)?.name).toBe('お札そろい');
  });

  it('そらまめ（キャラの番号が null）なら、おそろい中にしない', () => {
    expect(activeSet('cherry-blossoms', 'frame-sakura', null)).toBeNull();
  });

  it('片方だけ・組がちがう・何も付けていないときは、おそろい中にしない', () => {
    expect(activeSet('cherry-blossoms', null, 3)).toBeNull();
    expect(activeSet(null, 'frame-sakura', 3)).toBeNull();
    expect(activeSet('cherry-blossoms', 'frame-snow', 3)).toBeNull();
    expect(activeSet('stars', 'frame-gold-thin', 3)).toBeNull();
    expect(activeSet(null, null, 3)).toBeNull();
    expect(activeSet(undefined, undefined, 3)).toBeNull();
  });
});

describe('組の相手', () => {
  it('オーラからも枠からも、入っている組と相手がわかる', () => {
    expect(setOfItem('cherry-blossoms')?.id).toBe('spring');
    expect(setOfItem('frame-sakura')?.id).toBe('spring');
    expect(setPartnerId('cherry-blossoms')).toBe('frame-sakura');
    expect(setPartnerId('frame-sakura')).toBe('cherry-blossoms');
  });

  it('どの組にも入っていなければ undefined', () => {
    expect(setOfItem('stars')).toBeUndefined();
    expect(setPartnerId('frame-gold-thin')).toBeUndefined();
  });
});

describe('新しくそろった組（ガチャの結果。DESIGN-UPDATE-3 §2.3）', () => {
  it('前は片方だけで、あとで両方そろった組だけを返す', () => {
    const before = ids('cherry-blossoms', 'snowflakes', 'frame-snow');
    const after = ids('cherry-blossoms', 'snowflakes', 'frame-snow', 'frame-sakura', 'stamps');
    expect(setsCompletedBy(before, after).map((set) => set.name)).toEqual(['春そろい']);
  });

  it('一度に2つとも手に入れても、そろったことになる', () => {
    expect(setsCompletedBy(ids(), ids('arrows', 'frame-compass')).map((set) => set.name)).toEqual(['旅人そろい']);
  });

  it('前からそろっていた組は返さない', () => {
    const both = ids('cherry-blossoms', 'frame-sakura');
    expect(setsCompletedBy(both, both)).toEqual([]);
  });
});

describe('図鑑に出す組（DESIGN-UPDATE-3 §2.3）', () => {
  it('シークレットの組は、オーラ・枠どちらでもシークレットを1つ持つまで出さない', () => {
    expect(visibleSets(ids('cherry-blossoms'))).toHaveLength(13);
    expect(visibleSets(ids('frame-shimenawa'))).toHaveLength(17);
    expect(visibleSets(ids('kitsunebi'))).toHaveLength(17);
    expect(visibleSets(ids()).some(isSecretSet)).toBe(false);
  });

  it('シークレットの組の名前は、組の2つのうち1つも持っていなければ「？？？」', () => {
    const ofuda = ITEM_SETS.find((set) => set.id === 'ofuda')!;
    expect(setLabel(ofuda, ids('kitsunebi'))).toBe('？？？');
    expect(setLabel(ofuda, ids('frame-barrier-ofuda'))).toBe('お札そろい');
    expect(setLabel(ofuda, ids('ofuda'))).toBe('お札そろい');
  });

  it('通常の組の名前は、持っていなくても出す', () => {
    const spring = ITEM_SETS.find((set) => set.id === 'spring')!;
    expect(setLabel(spring, ids())).toBe('春そろい');
    expect(isSecretSet(spring)).toBe(false);
  });
});

describe('おそろいの案内（ガチャの「オーラ」「枠」の画面。DESIGN-UPDATE-3 §2.3）', () => {
  it('「相手の名前と一緒に装備すると『組の名前』」', () => {
    expect(pairHintText('frame-sakura', ids())).toBe('桜と一緒に装備すると『春そろい』');
    expect(pairHintText('cherry-blossoms', ids())).toBe('桜の輪と一緒に装備すると『春そろい』');
  });

  it('相手がまだ持っていないシークレットなら、相手の名前は「？？？」', () => {
    expect(pairHintText('ofuda', ids('ofuda'))).toBe('？？？と一緒に装備すると『お札そろい』');
    expect(pairHintText('ofuda', ids('ofuda', 'frame-barrier-ofuda'))).toBe('結界の札と一緒に装備すると『お札そろい』');
  });

  it('どの組にも入っていなければ null', () => {
    expect(pairHintText('frame-gold-thin', ids())).toBeNull();
  });
});
