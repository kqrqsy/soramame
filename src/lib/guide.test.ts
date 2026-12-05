import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { AURAS } from '../data/auras';
import { GACHA_ITEMS } from '../data/gachaItems';
import {
  aboutHours,
  beanRows,
  fragmentRows,
  gachaRateRows,
  guideSections,
  rankRows,
  souvenirRateRows,
  unlockCostRows,
  type GuideBlock,
} from './guide';

/** ブロックの中の文字をすべて取り出す */
function textsOf(block: GuideBlock): string[] {
  switch (block.kind) {
    case 'heading':
    case 'text':
      return [block.text];
    case 'steps':
    case 'list':
      return block.items;
    case 'table':
      return [...block.head, ...block.rows.flat()];
  }
}

describe('使い方の表（数字は gameConfig から作る）', () => {
  it('豆のもらい方（SPEC §7.1）', () => {
    expect(beanRows()).toEqual([
      ['50km進むごと', '1粒'],
      ['首都に到着', '5粒'],
      ['おみやげがかぶった', '10粒'],
      ['おみやげが「準備中」だった', '10粒'],
    ]);
  });

  it('ガチャの出る確率（SPEC §7.2）。シークレットを持っていれば名前を出す', () => {
    expect(gachaRateRows(true)).toEqual([
      ['N', '59%'],
      ['R', '30%'],
      ['SR', '8%'],
      ['SSR', '2%'],
      ['シークレット', '1%'],
    ]);
  });

  it('シークレットを1つも持っていないときは、名前を「？？？」にする（SPEC §8.4・§8.5）', () => {
    expect(gachaRateRows(false).at(-1)).toEqual(['？？？', '1%']);
    expect(fragmentRows(false).at(-1)).toEqual(['？？？', '30', '300']);
  });

  it('かぶったときのかけらと、交換に必要なかけら（SPEC §7.3）', () => {
    expect(fragmentRows(true)).toEqual([
      ['N', '1', '5'],
      ['R', '3', '15'],
      ['SR', '10', '50'],
      ['SSR', '30', '150'],
      ['シークレット', '30', '300'],
    ]);
  });

  it('キャラの解放の豆：最初の1人は無料、2人目から300・400・500…（SPEC §9.4）', () => {
    expect(unlockCostRows(5)).toEqual([
      ['1人目', '無料'],
      ['2人目', '300粒'],
      ['3人目', '400粒'],
      ['4人目', '500粒'],
      ['5人目', '600粒'],
    ]);
  });

  it('おみやげの★の確率（SPEC §10）', () => {
    expect(souvenirRateRows()).toEqual([
      ['★1', '50%'],
      ['★2', '30%'],
      ['★3', '20%'],
    ]);
  });

  it('週間段位の境目と、1日あたりの平均（SPEC §16.1）', () => {
    expect(rankRows()).toEqual([
      ['ブロンズ', '14時間未満', '2時間未満'],
      ['シルバー', '14〜21時間', '2〜3時間'],
      ['ゴールド', '21〜28時間', '3〜4時間'],
      ['プラチナ', '28〜35時間', '4〜5時間'],
      ['ダイヤ', '35時間以上', '5時間以上'],
    ]);
  });
});

describe('距離から、かかる作業時間の目安を出す', () => {
  it('分速20kmなら、1,200kmは約1時間', () => {
    expect(aboutHours(1200)).toBe('約1時間');
  });

  it('時間は四捨五入する（154,254kmは約129時間）', () => {
    expect(aboutHours(154_254)).toBe('約129時間');
  });
});

/** 使い方の文（見出しも）をすべてつなげる */
function allText(secretOpen: boolean): string {
  return guideSections({ secretOpen })
    .flatMap((s) => [s.title, ...s.blocks.flatMap(textsOf)])
    .join('\n');
}

describe('使い方のシークレットの出し方（SPEC §8.4）', () => {
  it('1つも持っていない間は、「シークレット」「幻想郷シリーズ」の名前を出さない', () => {
    const text = allText(false);
    expect(text).not.toContain('シークレット');
    expect(text).not.toContain('幻想郷');
    expect(text).toContain('？？？');
  });

  it('1つ持ったら、名前と数を出す', () => {
    expect(allText(true)).toContain(`シークレット「幻想郷シリーズ」${AURAS.filter((a) => a.rarity === 'SECRET').length}種`);
  });
});

describe('使い方の中身', () => {
  // シークレットを持っていないときと、持っているときの両方を調べる
  const sections = [...guideSections({ secretOpen: false }), ...guideSections({ secretOpen: true })];

  it('見出しはすべて違い、どの見出しにも中身がある', () => {
    const once = guideSections({ secretOpen: true });
    expect(once.length).toBeGreaterThan(0);
    expect(new Set(once.map((s) => s.id)).size).toBe(once.length);
    for (const section of sections) {
      expect(section.title).not.toBe('');
      expect(section.blocks.length).toBeGreaterThan(0);
    }
  });

  it('数字の入れ忘れ（undefined・NaN）や空の文がない', () => {
    for (const section of sections) {
      for (const text of section.blocks.flatMap(textsOf)) {
        expect(text, section.title).not.toMatch(/undefined|NaN|null/);
        expect(text.trim(), section.title).not.toBe('');
      }
    }
  });

  it('表の行の数は、見出しの列の数とそろっている', () => {
    for (const section of sections) {
      for (const block of section.blocks) {
        if (block.kind !== 'table') continue;
        for (const row of block.rows) expect(row.length, section.title).toBe(block.head.length);
      }
    }
  });

  it('ルートの首都の数と1周の距離は、ルートのデータから出す（197か所・154,254km）', () => {
    const all = allText(false);
    expect(all).toContain('197か所');
    expect(all).toContain('154,254km');
  });
});

describe('使い方の地図と休憩中の画像（SPEC §13.2〜§13.4）', () => {
  const text = allText(false);

  it('地図は指で動かし（ピンチ・なぞる）、「現在地」「区間」のボタンがあり、点を押すと首都の名前が出ることを書く（DESIGN.md §11.2）', () => {
    expect(text).toContain('2本の指で広げる・狭める');
    expect(text).toContain('1本の指でなぞる');
    expect(text).toContain('「現在地」');
    expect(text).toContain('「区間」');
    expect(text).toContain('点を押すと、その首都の名前');
    expect(text).not.toContain('「＋」「－」');
  });

  it('いちばん拡大すると、画面の横幅が約40km（gameConfig から）', () => {
    expect(text).toContain(`約${GAME_CONFIG.map.gesture.maxZoomWidthKm}km`);
  });

  it('休憩中の画像は横長（3:2）がおすすめで、1024pxまで保存することを書く', () => {
    expect(text).toContain('横長（3:2）');
    expect(text).toContain('1024px');
  });

  it('休憩の画面はハガキの形で、休憩中の画像がないときはカフェの絵になることを書く（DESIGN.md §11.4）', () => {
    expect(text).toContain('休憩のハガキ');
    expect(text).toContain('ぼかして');
    expect(text).toContain('休憩中の画像を登録していないキャラと、仮キャラ「そらまめ」は、カフェの絵');
  });
});

describe('使い方の、画面の操作（DESIGN.md §3・§4・§6）', () => {
  const text = allText(false);

  it('「前回と同じで開始」と「設定を変えて開始」を書く', () => {
    expect(text).toContain('前回と同じで開始');
    expect(text).toContain('設定を変えて開始');
  });

  it('終了は長押し（秒数は gameConfig から）で、途中で離すと取り消すことを書く', () => {
    expect(text).toContain(`「長押しで終了」を${GAME_CONFIG.ui.longPressMs / 1000}秒押し続けます`);
    expect(text).toContain('途中で指を離すと取り消し');
  });

  it('作業中は下のタブが消え、「メニュー」と「作業中 ・ 戻る」で行き来することを書く', () => {
    expect(text).toContain('メニュー');
    expect(text).toContain('「作業中 ・ 戻る」');
  });

  it('旅だより（約5秒ごと）と、画面を消さない設定を書く', () => {
    expect(text).toContain('旅だより');
    expect(text).toContain(`約${GAME_CONFIG.ticker.intervalSec}秒ごと`);
    expect(text).toContain('作業中は画面を消さない');
  });

  it('図鑑では、まだ持っていないオーラは影だけを出すことを書く', () => {
    expect(text).toContain('影だけ');
  });
});

describe('使い方の、ハガキの絵（SPEC §14.4）', () => {
  const text = allText(false);

  it('登録したキャラは到着ポーズの絵、仮キャラは空と天気の絵、どちらにも「そらまめ便」の消印', () => {
    expect(text).toContain('登録したキャラは到着ポーズの絵');
    expect(text).toContain('到着ポーズを登録していないキャラと、仮キャラ「そらまめ」のハガキは');
    expect(text).toContain('「そらまめ便」の消印');
  });

  it('到着ポーズは横長（3:2）がおすすめで、保存する大きさは gameConfig から出す', () => {
    expect(text).toContain('到着ポーズの画像は、首都に着いたときのハガキいっぱいに横長で出す');
    expect(text).toContain(`到着ポーズの画像は${GAME_CONFIG.character.arrivalImageMaxPx}px`);
  });
});

describe('使い方の、まとめ引き（DESIGN.md §11.1）', () => {
  const text = allText(false);

  it('まとめて最大10回引け、値段と確率は1回ずつと同じことを書く', () => {
    expect(text).toContain(`まとめて最大${GAME_CONFIG.gacha.multiMax}回`);
    expect(text).toContain('値段と確率は、1回ずつ引くのと同じ');
  });

  it('結果の券は、押すとめくれ、「全部めくる」ではいちばんレア度の高い券が最後になることを書く', () => {
    expect(text).toContain('「全部めくる」');
    expect(text).toContain('いちばんレア度の高い券が最後');
  });
});

describe('使い方の、アイコン枠・おそろい・コレクション（DESIGN-UPDATE-2・3）', () => {
  const closed = allText(false);
  const open = allText(true);
  const titles = guideSections({ secretOpen: false }).map((s) => s.title);

  it('見出しは「ガチャ・オーラ・アイコン枠」', () => {
    expect(titles).toContain('ガチャ・オーラ・アイコン枠');
  });

  it('下のタブは「ガチャ」で、上の切り替えは「ガチャ／オーラ／枠／キャラ」。古い「オーラ」の画面という書き方は残さない', () => {
    expect(closed).toContain('ホーム・ガチャ・図鑑・記録・設定');
    expect(closed).toContain('「ガチャ／オーラ／枠／キャラ」');
    expect(closed).not.toContain('「オーラ」の画面');
    expect(closed).not.toContain('ホーム・オーラ・図鑑');
  });

  it('枠の数はデータから出し、そらまめには付かないことを書く', () => {
    const normalFrames = GACHA_ITEMS.filter((item) => item.kind === 'frame' && item.rarity !== 'SECRET').length;
    expect(closed).toContain(`アイコン枠は${normalFrames}種`);
    expect(closed).toContain('そらまめには付きません');
  });

  it('おそろい：組の例・そらまめでは数えないこと・作業を終えると称号', () => {
    expect(closed).toContain('春そろい');
    expect(closed).toContain('そらまめを使っているときは、おそろいになりません');
    expect(closed).toContain('作業を終えると');
  });

  it('記録・段位・実績に、おそろいとコレクションの実績を書く', () => {
    expect(closed).toContain('おそろい上手');
    expect(closed).toContain('コレクション');
    expect(closed).toContain('N全種');
    expect(closed).toContain('そらまめ大図鑑');
  });

  it('シークレットを持つまでは、シークレットのコレクションの実績の名前を出さない', () => {
    expect(closed).not.toContain('幻想の旅人');
    expect(open).toContain('幻想の旅人');
    expect(open).toContain('結界の番人');
  });

  it('ハガキの差出人の印を書く', () => {
    expect(closed).toContain('差出人の印');
  });
});
