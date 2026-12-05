import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { AURAS, RARITIES, type Rarity } from '../data/auras';
import {
  autoEquipChoice,
  batchSummary,
  batchSummaryText,
  drawGacha,
  drawGachaBatch,
  exchangeBlocker,
  exchangeCost,
  exchangeTargets,
  multiPullConfirmText,
  multiPullCount,
  multiPullLabel,
  ownsSecret,
  pickAuraOfRarity,
  pickRarity,
  pickupAura,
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

function idsOf(rarity: Rarity): string[] {
  return AURAS.filter((a) => a.rarity === rarity).map((a) => a.id);
}

describe('オーラの一覧（SPEC §8.1・§8.4）', () => {
  it('N 15・R 12・SR 8・SSR 5・シークレット 8', () => {
    expect(idsOf('N')).toHaveLength(15);
    expect(idsOf('R')).toHaveLength(12);
    expect(idsOf('SR')).toHaveLength(8);
    expect(idsOf('SSR')).toHaveLength(5);
    expect(idsOf('SECRET')).toHaveLength(8);
  });

  it('ID と名前は重ならない', () => {
    expect(new Set(AURAS.map((a) => a.id)).size).toBe(AURAS.length);
    expect(new Set(AURAS.map((a) => a.name)).size).toBe(AURAS.length);
  });

  it('季節ピックアップは 春＝桜・夏＝蛍・秋＝紅葉・冬＝雪の結晶（SPEC §7.4）', () => {
    expect(pickupAura('spring')?.name).toBe('桜');
    expect(pickupAura('summer')?.name).toBe('蛍');
    expect(pickupAura('autumn')?.name).toBe('紅葉');
    expect(pickupAura('winter')?.name).toBe('雪の結晶');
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

describe('pickAuraOfRarity（同じレア度の中から1つ選ぶ）', () => {
  function countPicks(rarity: Rarity, n: number, season: Parameters<typeof pickAuraOfRarity>[2]) {
    const counts = new Map<string, number>();
    for (const r of evenly(n)) {
      const aura = pickAuraOfRarity(rarity, r, season);
      expect(aura.rarity).toBe(rarity);
      counts.set(aura.id, (counts.get(aura.id) ?? 0) + 1);
    }
    return counts;
  }

  it('季節ピックアップがなければ均等', () => {
    const counts = countPicks('N', 1500, null);
    for (const id of idsOf('N')) expect(counts.get(id)).toBe(100);
  });

  it('季節ピックアップのオーラは重み3倍（春なら桜）', () => {
    const weight = GAME_CONFIG.gacha.seasonalPickupWeight;
    const others = idsOf('R').length - 1;
    const counts = countPicks('R', (others + weight) * 1000, 'spring');
    expect(counts.get('cherry-blossoms')).toBe(weight * 1000);
    for (const id of idsOf('R').filter((id) => id !== 'cherry-blossoms')) expect(counts.get(id)).toBe(1000);
  });

  it('ピックアップの対象がないレア度は、季節があっても均等', () => {
    const counts = countPicks('SR', 800, 'winter');
    for (const id of idsOf('SR')) expect(counts.get(id)).toBe(100);
  });

  it('シークレット8種も均等', () => {
    const counts = countPicks('SECRET', 800, 'summer');
    for (const id of idsOf('SECRET')) expect(counts.get(id)).toBe(100);
  });
});

describe('drawGacha（1回引く）', () => {
  it('1つ目の乱数でレア度、2つ目の乱数でオーラを決める', () => {
    expect(drawGacha(scripted(0.995, 0), null).id).toBe(idsOf('SECRET')[0]);
    expect(drawGacha(scripted(0.5, 0.999), null).id).toBe(idsOf('N').at(-1));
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
  it('持っていなければ新しいオーラで、かけらは0', () => {
    const aura = AURAS.find((a) => a.rarity === 'SR')!;
    expect(resolveDraw(aura, new Set())).toEqual({ aura, isNew: true, fragments: 0 });
  });

  it('かぶったら、レア度に応じたかけらになる（シークレットは30）', () => {
    for (const rarity of RARITIES) {
      const aura = AURAS.find((a) => a.rarity === rarity)!;
      expect(resolveDraw(aura, new Set([aura.id]))).toEqual({
        aura,
        isNew: false,
        fragments: GAME_CONFIG.fragments.onDuplicate[rarity],
      });
    }
  });
});

describe('交換（SPEC §7.3）', () => {
  const firstSecret = AURAS.find((a) => a.rarity === 'SECRET')!;
  const secondSecret = AURAS.filter((a) => a.rarity === 'SECRET')[1]!;
  const anN = AURAS.find((a) => a.rarity === 'N')!;

  it('交換に必要なかけらはレア度ごとに決まっている（シークレットは300）', () => {
    for (const rarity of RARITIES) {
      const aura = AURAS.find((a) => a.rarity === rarity)!;
      expect(exchangeCost(aura)).toBe(GAME_CONFIG.fragments.exchangeCost[rarity]);
    }
  });

  it('シークレットを1つも持っていない間は、交換の一覧にシークレットを出さない', () => {
    const owned = new Set([anN.id]);
    expect(ownsSecret(owned)).toBe(false);
    const targets = exchangeTargets(owned);
    expect(targets.some((a) => a.rarity === 'SECRET')).toBe(false);
    expect(targets.some((a) => a.id === anN.id)).toBe(false); // 持っているものも出さない
    expect(targets).toHaveLength(AURAS.length - 8 - 1);
  });

  it('シークレットを1つ持つと、まだ持っていないシークレットも交換できる', () => {
    const owned = new Set([firstSecret.id]);
    expect(ownsSecret(owned)).toBe(true);
    const targets = exchangeTargets(owned);
    expect(targets.some((a) => a.id === secondSecret.id)).toBe(true);
    expect(targets.some((a) => a.id === firstSecret.id)).toBe(false);
  });

  it('交換できない理由：持っている／まだ出ていない／かけらが足りない', () => {
    expect(exchangeBlocker(anN, new Set([anN.id]), 999)).toBe('owned');
    expect(exchangeBlocker(secondSecret, new Set(), 999)).toBe('hidden');
    expect(exchangeBlocker(anN, new Set(), exchangeCost(anN) - 1)).toBe('notEnough');
    expect(exchangeBlocker(anN, new Set(), exchangeCost(anN))).toBeNull();
    expect(exchangeBlocker(secondSecret, new Set([firstSecret.id]), exchangeCost(secondSecret))).toBeNull();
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
  /** 決めた順に数を返す、テスト用の乱数 */
  function scripted(...values: number[]) {
    let i = 0;
    return () => values[i++]!;
  }
  const firstN = AURAS.find((a) => a.rarity === 'N')!;
  const firstR = AURAS.find((a) => a.rarity === 'R')!;

  it('引いた順に結果を返す。同じまとめ引きの中で2回目に出たものは、かぶり（かけら）', () => {
    const outcomes = drawGachaBatch(scripted(0.5, 0, 0.6, 0, 0.5, 0), null, 3, new Set());
    expect(outcomes).toEqual([
      { aura: firstN, isNew: true, fragments: 0 },
      { aura: firstR, isNew: true, fragments: 0 },
      { aura: firstN, isNew: false, fragments: GAME_CONFIG.fragments.onDuplicate.N },
    ]);
  });

  it('もう持っているオーラは、1回目からかぶり', () => {
    const outcomes = drawGachaBatch(scripted(0.6, 0), null, 1, new Set([firstR.id]));
    expect(outcomes).toEqual([{ aura: firstR, isNew: false, fragments: GAME_CONFIG.fragments.onDuplicate.R }]);
  });

  it('季節ピックアップは、N回とも同じ季節で決める', () => {
    // Rの中で、桜（1番目）の重みが3倍になるので、真ん中より手前は桜になる
    const outcomes = drawGachaBatch(scripted(0.6, 0.2, 0.6, 0.2), 'spring', 2, new Set());
    expect(outcomes.map((o) => o.aura.name)).toEqual(['桜', '桜']);
  });
});

describe('autoEquipChoice（何も装備していないときに装備するオーラ）', () => {
  const [n1, n2] = AURAS.filter((a) => a.rarity === 'N');
  const [sr1, sr2] = AURAS.filter((a) => a.rarity === 'SR');
  const ssr = AURAS.find((a) => a.rarity === 'SSR')!;

  it('初めて手に入れた中で、いちばんレア度の高いもの', () => {
    const outcomes = [
      { aura: n1!, isNew: true, fragments: 0 },
      { aura: sr1!, isNew: true, fragments: 0 },
      { aura: ssr, isNew: false, fragments: 30 },
    ];
    expect(autoEquipChoice(outcomes)).toBe(sr1);
  });

  it('同じレア度なら、先に出たもの', () => {
    const outcomes = [
      { aura: n2!, isNew: true, fragments: 0 },
      { aura: sr2!, isNew: true, fragments: 0 },
      { aura: sr1!, isNew: true, fragments: 0 },
    ];
    expect(autoEquipChoice(outcomes)).toBe(sr2);
  });

  it('初めてのものがなければ null', () => {
    expect(autoEquipChoice([{ aura: n1!, isNew: false, fragments: 1 }])).toBeNull();
    expect(autoEquipChoice([])).toBeNull();
  });
});

describe('revealAllOrder（「全部めくる」でめくる順）', () => {
  const pick = (rarity: Rarity) => ({ aura: AURAS.find((a) => a.rarity === rarity)!, isNew: true, fragments: 0 });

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
    const [a, b] = AURAS;
    const outcomes = [
      { aura: a!, isNew: true, fragments: 0 },
      { aura: b!, isNew: false, fragments: 3 },
      { aura: a!, isNew: false, fragments: 1 },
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
