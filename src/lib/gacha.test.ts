import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { RARITIES, type Rarity } from '../data/auras';
import { GACHA_ITEMS, gachaItemById, itemsOf, type GachaItem } from '../data/gachaItems';
import {
  autoEquipChoice,
  batchSummary,
  batchSummaryText,
  drawGacha,
  drawGachaBatch,
  duplicateFragments,
  exchangeBlocker,
  exchangeCost,
  exchangeTargets,
  multiPullConfirmText,
  multiPullCount,
  multiPullLabel,
  ownsSecret,
  pickItemOfRarity,
  pickRarity,
  pickupItems,
  pickupLabel,
  rarityContents,
  rarityContentsText,
  revealAllOrder,
  resolveDraw,
  seasonAt,
} from './gacha';

/** 0〜1 を等間隔に n 個（それぞれの区間の真ん中）。確率どおりに分かれるかを、乱数なしで確かめるのに使う */
function evenly(n: number): number[] {
  return Array.from({ length: n }, (_, i) => (i + 0.5) / n);
}

/** 決めた順に数を返す、テスト用の乱数 */
function scripted(...values: number[]) {
  let i = 0;
  return () => values[i++]!;
}

/** そのレア度のオーラと枠を合わせた ID（抽選の並び） */
function idsOf(rarity: Rarity): string[] {
  return GACHA_ITEMS.filter((item) => item.rarity === rarity).map((item) => item.id);
}

const item = (id: string): GachaItem => gachaItemById(id)!;

describe('季節ピックアップ（SPEC §7.4・DESIGN-UPDATE-2 §5）', () => {
  it('春＝桜・桜の輪、夏＝蛍・朝顔の輪、秋＝紅葉・紅葉の輪、冬＝雪の結晶・雪の輪', () => {
    expect(pickupItems('spring').map((i) => i.name)).toEqual(['桜', '桜の輪']);
    expect(pickupItems('summer').map((i) => i.name)).toEqual(['蛍', '朝顔の輪']);
    expect(pickupItems('autumn').map((i) => i.name)).toEqual(['紅葉', '紅葉の輪']);
    expect(pickupItems('winter').map((i) => i.name)).toEqual(['雪の結晶', '雪の輪']);
    expect(pickupItems('winter').map((i) => i.kind)).toEqual(['aura', 'frame']);
  });
});

describe('pickupLabel（季節ピックアップの表示。DESIGN-UPDATE-2 §5）', () => {
  it('オーラと枠の両方の名前を「」でくくって並べる', () => {
    expect(pickupLabel('winter')).toBe('「雪の結晶」「雪の輪」');
    expect(pickupLabel('summer')).toBe('「蛍」「朝顔の輪」');
  });
});

describe('rarityContentsText（出る確率の表の「オーラ○種・枠○種」）', () => {
  it('レア度ごとの数を文にする', () => {
    expect(rarityContentsText('N')).toBe('オーラ30種・枠8種');
    expect(rarityContentsText('SECRET')).toBe('オーラ12種・枠4種');
  });
});

describe('rarityContents（出る確率の表の「オーラ○種・枠○種」。DESIGN-UPDATE-2 §6.2）', () => {
  it('レア度ごとの、オーラと枠の数', () => {
    expect(rarityContents('N')).toEqual({ aura: 30, frame: 8 });
    expect(rarityContents('SSR')).toEqual({ aura: 10, frame: 3 });
    expect(rarityContents('SECRET')).toEqual({ aura: 12, frame: 4 });
  });
});

describe('pickRarity（排出率。SPEC §7.2）', () => {
  it('乱数の値ごとのレア度', () => {
    expect(pickRarity(0)).toBe('N');
    expect(pickRarity(0.5)).toBe('N');
    expect(pickRarity(0.6)).toBe('R');
    expect(pickRarity(0.9)).toBe('SR');
    expect(pickRarity(0.98)).toBe('SSR');
    expect(pickRarity(0.995)).toBe('SECRET');
    expect(pickRarity(0.999999999)).toBe('SECRET');
  });

  it('等間隔に10,000回引くと、排出率どおりに分かれる（シークレット1%を含む）', () => {
    const counts = new Map<Rarity, number>();
    for (const r of evenly(10000)) {
      const rarity = pickRarity(r);
      counts.set(rarity, (counts.get(rarity) ?? 0) + 1);
    }
    for (const rarity of RARITIES) {
      expect(Math.abs((counts.get(rarity) ?? 0) - GAME_CONFIG.gacha.rates[rarity] * 10000)).toBeLessThanOrEqual(1);
    }
  });
});

describe('pickItemOfRarity（同じレア度のオーラと枠を合わせた中から1つ選ぶ。DESIGN-UPDATE-2 §1.2）', () => {
  function countPicks(rarity: Rarity, n: number, season: Parameters<typeof pickItemOfRarity>[2]) {
    const counts = new Map<string, number>();
    for (const r of evenly(n)) {
      const picked = pickItemOfRarity(rarity, r, season);
      expect(picked.rarity).toBe(rarity);
      counts.set(picked.id, (counts.get(picked.id) ?? 0) + 1);
    }
    return counts;
  }

  it('季節ピックアップがなければ、オーラも枠も均等（N は 38種）', () => {
    const ids = idsOf('N');
    expect(ids).toHaveLength(38);
    const counts = countPicks('N', ids.length * 100, null);
    for (const id of ids) expect(counts.get(id), id).toBe(100);
    expect(ids.filter((id) => item(id).kind === 'frame')).toHaveLength(8);
  });

  it('季節ピックアップは、オーラと枠の両方の重みが3倍（春なら桜と桜の輪）', () => {
    const weight = GAME_CONFIG.gacha.seasonalPickupWeight;
    const ids = idsOf('R');
    const others = ids.length - 2;
    const counts = countPicks('R', (others + weight * 2) * 100, 'spring');
    expect(counts.get('cherry-blossoms')).toBe(weight * 100);
    expect(counts.get('frame-sakura')).toBe(weight * 100);
    for (const id of ids.filter((id) => id !== 'cherry-blossoms' && id !== 'frame-sakura')) expect(counts.get(id), id).toBe(100);
  });

  it('夏は、蛍と朝顔の輪が3倍（朝顔のオーラはふつう）', () => {
    const weight = GAME_CONFIG.gacha.seasonalPickupWeight;
    const ids = idsOf('R');
    const counts = countPicks('R', (ids.length - 2 + weight * 2) * 100, 'summer');
    expect(counts.get('fireflies')).toBe(weight * 100);
    expect(counts.get('frame-morning-glory')).toBe(weight * 100);
    expect(counts.get('morning-glories')).toBe(100);
  });

  it('ピックアップの対象がないレア度は、季節があっても均等', () => {
    const ids = idsOf('SR');
    const counts = countPicks('SR', ids.length * 100, 'winter');
    for (const id of ids) expect(counts.get(id)).toBe(100);
  });

  it('シークレット16種（オーラ12・枠4）も均等', () => {
    const ids = idsOf('SECRET');
    expect(ids).toHaveLength(16);
    const counts = countPicks('SECRET', 1600, 'summer');
    for (const id of ids) expect(counts.get(id)).toBe(100);
  });

  it('1回で枠が出る確率は、約22.5%（DESIGN-UPDATE-2 §1.2。季節ピックアップなし）', () => {
    const frameShare = RARITIES.reduce((sum, rarity) => {
      const c = rarityContents(rarity);
      return sum + GAME_CONFIG.gacha.rates[rarity] * (c.frame / (c.aura + c.frame));
    }, 0);
    expect(frameShare).toBeCloseTo(0.225, 2);
  });
});

describe('drawGacha（1回引く）', () => {
  it('1つ目の乱数でレア度、2つ目の乱数でオーラか枠を決める', () => {
    expect(drawGacha(scripted(0.995, 0), null).id).toBe(idsOf('SECRET')[0]);
    expect(drawGacha(scripted(0.5, 0.999), null).id).toBe(idsOf('N').at(-1));
    expect(drawGacha(scripted(0.5, 0.999), null).kind).toBe('frame');
  });
});

describe('seasonAt（現在地の季節。SPEC §7.4）', () => {
  const TOKYO_LAT = 35.7;
  const SOUTH_LAT = -34;
  const month = (m: number) => new Date(2026, m - 1, 15, 12);

  it('北半球：3〜5月＝春、6〜8月＝夏、9〜11月＝秋、12〜2月＝冬', () => {
    expect([3, 4, 5].map((m) => seasonAt(TOKYO_LAT, month(m)))).toEqual(['spring', 'spring', 'spring']);
    expect([6, 7, 8].map((m) => seasonAt(TOKYO_LAT, month(m)))).toEqual(['summer', 'summer', 'summer']);
    expect([9, 10, 11].map((m) => seasonAt(TOKYO_LAT, month(m)))).toEqual(['autumn', 'autumn', 'autumn']);
    expect([12, 1, 2].map((m) => seasonAt(TOKYO_LAT, month(m)))).toEqual(['winter', 'winter', 'winter']);
  });

  it('南半球は6か月ずらす（4月は秋、7月は冬、12月は夏）', () => {
    expect(seasonAt(SOUTH_LAT, month(4))).toBe('autumn');
    expect(seasonAt(SOUTH_LAT, month(7))).toBe('winter');
    expect(seasonAt(SOUTH_LAT, month(10))).toBe('spring');
    expect(seasonAt(SOUTH_LAT, month(12))).toBe('summer');
  });

  it('熱帯（緯度±23.4°以内）はピックアップなし', () => {
    const tropic = GAME_CONFIG.tropicLatitude;
    expect(seasonAt(0, month(4))).toBeNull();
    expect(seasonAt(tropic, month(4))).toBeNull();
    expect(seasonAt(-tropic, month(4))).toBeNull();
    expect(seasonAt(tropic + 0.1, month(4))).toBe('spring');
    expect(seasonAt(-tropic - 0.1, month(4))).toBe('autumn');
  });
});

describe('resolveDraw（新しく手に入ったか、かぶったか。SPEC §7.3）', () => {
  it('持っていなければ新しく手に入れたもので、かけらは0', () => {
    const sr = itemsOf('frame', 'SR')[0]!;
    expect(resolveDraw(sr, new Set())).toEqual({ item: sr, isNew: true, fragments: 0 });
  });

  it('かぶったら、レア度に応じたかけらになる。オーラと枠で同じ（シークレットは30）', () => {
    for (const rarity of RARITIES) {
      for (const kind of ['aura', 'frame'] as const) {
        const it = itemsOf(kind, rarity)[0]!;
        expect(resolveDraw(it, new Set([it.id]))).toEqual({
          item: it,
          isNew: false,
          fragments: GAME_CONFIG.fragments.onDuplicate[rarity] * GAME_CONFIG.fragments.duplicateMultiplier,
        });
      }
    }
  });

  it('duplicateFragments：かぶったときのかけらに、duplicateMultiplier を掛ける', () => {
    expect(GAME_CONFIG.fragments.duplicateMultiplier).toBe(1);
    expect(duplicateFragments('SR', 1)).toBe(GAME_CONFIG.fragments.onDuplicate.SR);
    expect(duplicateFragments('SR', 2)).toBe(GAME_CONFIG.fragments.onDuplicate.SR * 2);
    expect(duplicateFragments('N', 2)).toBe(2);
  });
});

describe('交換（SPEC §7.3。かけらはオーラと枠で共通）', () => {
  const secretAuras = itemsOf('aura', 'SECRET');
  const secretFrames = itemsOf('frame', 'SECRET');
  const anN = itemsOf('aura', 'N')[0]!;
  const aFrame = itemsOf('frame', 'R')[0]!;

  it('交換に必要なかけらはレア度ごとに決まっている（オーラも枠も。シークレットは300）', () => {
    for (const rarity of RARITIES) {
      expect(exchangeCost(itemsOf('aura', rarity)[0]!)).toBe(GAME_CONFIG.fragments.exchangeCost[rarity]);
      expect(exchangeCost(itemsOf('frame', rarity)[0]!)).toBe(GAME_CONFIG.fragments.exchangeCost[rarity]);
    }
  });

  it('シークレットを1つも持っていない間は、交換の一覧にシークレットを出さない', () => {
    const owned = new Set([anN.id]);
    expect(ownsSecret(owned)).toBe(false);
    const auras = exchangeTargets(owned, 'aura');
    expect(auras.some((a) => a.rarity === 'SECRET')).toBe(false);
    expect(auras.some((a) => a.id === anN.id)).toBe(false); // 持っているものも出さない
    expect(auras).toHaveLength(80 - 1);
    expect(exchangeTargets(owned, 'frame')).toHaveLength(24);
    expect(exchangeTargets(owned, 'frame').every((f) => f.kind === 'frame')).toBe(true);
  });

  it('シークレットのオーラを1つ持つと、まだ持っていないシークレットのオーラも交換できる（枠のシークレットは、枠を1つ持つまで出ない）', () => {
    const owned = new Set([secretAuras[0]!.id]);
    expect(ownsSecret(owned)).toBe(true);
    expect(ownsSecret(owned, 'aura')).toBe(true);
    expect(ownsSecret(owned, 'frame')).toBe(false);
    const auras = exchangeTargets(owned, 'aura');
    expect(auras.some((a) => a.id === secretAuras[1]!.id)).toBe(true);
    expect(auras.some((a) => a.id === secretAuras[0]!.id)).toBe(false);
    expect(exchangeTargets(owned, 'frame').some((f) => f.rarity === 'SECRET')).toBe(false);
  });

  it('シークレットの枠を1つ持つと、ほかのシークレットの枠も交換できる', () => {
    const owned = new Set([secretFrames[0]!.id]);
    expect(ownsSecret(owned, 'frame')).toBe(true);
    expect(ownsSecret(owned, 'aura')).toBe(false);
    expect(exchangeTargets(owned, 'frame').filter((f) => f.rarity === 'SECRET')).toHaveLength(3);
  });

  it('交換できない理由：持っている／まだ出ていない／かけらが足りない', () => {
    const secondSecret = secretAuras[1]!;
    expect(exchangeBlocker(anN, new Set([anN.id]), 999)).toBe('owned');
    expect(exchangeBlocker(secondSecret, new Set(), 999)).toBe('hidden');
    expect(exchangeBlocker(secretFrames[1]!, new Set([secretAuras[0]!.id]), 999)).toBe('hidden');
    expect(exchangeBlocker(anN, new Set(), exchangeCost(anN) - 1)).toBe('notEnough');
    expect(exchangeBlocker(anN, new Set(), exchangeCost(anN))).toBeNull();
    expect(exchangeBlocker(aFrame, new Set(), exchangeCost(aFrame))).toBeNull();
    expect(exchangeBlocker(secondSecret, new Set([secretAuras[0]!.id]), exchangeCost(secondSecret))).toBeNull();
  });
});

// ---------------- まとめて引く（DESIGN.md §11.1） ----------------

describe('multiPullCount（いまの豆で、まとめて引ける回数）', () => {
  it('1回30粒で、最大10回。足りなければ0', () => {
    const cases: Array<[number, number]> = [
      [0, 0],
      [29, 0],
      [30, 1],
      [59, 1],
      [60, 2],
      [299, 9],
      [300, 10],
      [999, 10],
    ];
    for (const [beans, n] of cases) expect(multiPullCount(beans), `${beans}粒`).toBe(n);
  });
});

describe('drawGachaBatch（N回続けて引く）', () => {
  const firstN = item(idsOf('N')[0]!);
  const firstR = item(idsOf('R')[0]!);
  const lastN = item(idsOf('N').at(-1)!);

  it('引いた順に結果を返す。同じまとめ引きの中で2回目に出たものは、かぶり（かけら）', () => {
    const outcomes = drawGachaBatch(scripted(0.5, 0, 0.6, 0, 0.5, 0, 0.5, 0.999), null, 4, new Set());
    expect(outcomes).toEqual([
      { item: firstN, isNew: true, fragments: 0 },
      { item: firstR, isNew: true, fragments: 0 },
      { item: firstN, isNew: false, fragments: GAME_CONFIG.fragments.onDuplicate.N },
      { item: lastN, isNew: true, fragments: 0 },
    ]);
    expect(outcomes.map((o) => o.item.kind)).toEqual(['aura', 'aura', 'aura', 'frame']);
  });

  it('もう持っているものは、1回目からかぶり', () => {
    const outcomes = drawGachaBatch(scripted(0.6, 0), null, 1, new Set([firstR.id]));
    expect(outcomes).toEqual([{ item: firstR, isNew: false, fragments: GAME_CONFIG.fragments.onDuplicate.R }]);
  });

  it('季節ピックアップは、N回とも同じ季節で決める', () => {
    // Rの中で、桜（1番目）の重みが3倍になるので、いちばん手前は桜になる
    const outcomes = drawGachaBatch(scripted(0.6, 0.02, 0.6, 0.02), 'spring', 2, new Set());
    expect(outcomes.map((o) => o.item.name)).toEqual(['桜', '桜']);
  });
});

describe('autoEquipChoice（何も装備していないときに装備するもの。DESIGN-UPDATE-2 §4.1）', () => {
  const [n1, n2] = itemsOf('aura', 'N');
  const [sr1, sr2] = itemsOf('aura', 'SR');
  const ssr = itemsOf('aura', 'SSR')[0]!;
  const [fN, fN2] = itemsOf('frame', 'N');
  const fSR = itemsOf('frame', 'SR')[0]!;
  const fSSR = itemsOf('frame', 'SSR')[0]!;
  const out = (it: GachaItem, isNew = true) => ({ item: it, isNew, fragments: isNew ? 0 : 1 });

  it('オーラ：初めて手に入れたオーラの中で、いちばんレア度の高いもの（枠は数えない）', () => {
    expect(autoEquipChoice([out(n1!), out(sr1!), out(ssr, false), out(fSSR)], 'aura')).toBe(sr1);
  });

  it('枠：初めて手に入れた枠の中で、いちばんレア度の高いもの', () => {
    expect(autoEquipChoice([out(fN!), out(ssr), out(fSR), out(fSSR, false)], 'frame')).toBe(fSR);
    expect(autoEquipChoice([out(fN2!), out(fN!)], 'frame')).toBe(fN2);
  });

  it('同じレア度なら、先に出たもの', () => {
    expect(autoEquipChoice([out(n2!), out(sr2!), out(sr1!)], 'aura')).toBe(sr2);
  });

  it('その種類の初めてのものがなければ null', () => {
    expect(autoEquipChoice([out(n1!, false)], 'aura')).toBeNull();
    expect(autoEquipChoice([out(n1!)], 'frame')).toBeNull();
    expect(autoEquipChoice([], 'aura')).toBeNull();
  });
});

describe('revealAllOrder（「全部めくる」でめくる順）', () => {
  const pick = (rarity: Rarity) => ({ item: itemsOf('aura', rarity)[0]!, isNew: true, fragments: 0 });

  it('まだめくっていない券を、レア度の低い順に。いちばんレア度の高い券が最後', () => {
    const outcomes = [pick('SR'), pick('N'), pick('SECRET'), pick('R'), pick('N')];
    expect(revealAllOrder(outcomes, new Set())).toEqual([1, 4, 3, 0, 2]);
  });

  it('もうめくった券は入れない', () => {
    const outcomes = [pick('SR'), pick('N'), pick('SSR')];
    expect(revealAllOrder(outcomes, new Set([1]))).toEqual([0, 2]);
  });
});

describe('batchSummary（結果のまとめ）', () => {
  it('NEW の数・かぶりの数・かぶりでもらったかけらの合計', () => {
    const [a, b] = GACHA_ITEMS;
    const outcomes = [
      { item: a!, isNew: true, fragments: 0 },
      { item: b!, isNew: false, fragments: 3 },
      { item: a!, isNew: false, fragments: 1 },
    ];
    expect(batchSummary(outcomes)).toEqual({ newCount: 1, duplicateCount: 2, fragments: 4 });
  });
});

describe('まとめ引きのボタンと確かめる文（DESIGN.md §11.1）', () => {
  it('10回は「10連」、それより少ないときは「まとめて N回」。値段は N×30粒', () => {
    expect(multiPullLabel(10)).toBe('10連（300粒）');
    expect(multiPullLabel(9)).toBe('まとめて 9回（270粒）');
    expect(multiPullLabel(2)).toBe('まとめて 2回（60粒）');
  });

  it('押したら「豆○粒で N回引きます」と確かめる', () => {
    expect(multiPullConfirmText(10)).toBe('豆300粒で 10回引きます');
    expect(multiPullConfirmText(4)).toBe('豆120粒で 4回引きます');
  });

  it('結果のまとめの文', () => {
    expect(batchSummaryText({ newCount: 3, duplicateCount: 7, fragments: 12 })).toBe('NEW 3個 ・ かぶり 7個（かけら＋12）');
    expect(batchSummaryText({ newCount: 2, duplicateCount: 0, fragments: 0 })).toBe('NEW 2個 ・ かぶり 0個');
  });
});
