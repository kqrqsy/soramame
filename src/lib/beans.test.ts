import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { beansForArrivals, beansForDistance, beansForSouvenirDuplicates, sessionBeans } from './beans';

const PER_KM = GAME_CONFIG.beans.perKm;

describe('beansForDistance（50km進むごとに1粒。SPEC §7.1）', () => {
  it('累計の距離が50kmの倍数を越えるたびに1粒', () => {
    expect(beansForDistance(0, PER_KM * 3)).toBe(3);
  });

  it('端数は次の作業に持ち越す（30km＋30km で1粒）', () => {
    expect(beansForDistance(0, 30)).toBe(0);
    expect(beansForDistance(30, 60)).toBe(1);
  });

  it('豆を数え始める前に進んでいた距離の端数も、そのまま持ち越す', () => {
    // 1,608km 進んだところから 42km 進むと、1,650km を越えて1粒
    expect(beansForDistance(1608, 1650)).toBe(1);
    expect(beansForDistance(1608, 1649)).toBe(0);
  });

  it('小数の計算誤差で、ちょうど50kmの倍数を取りこぼさない', () => {
    expect(beansForDistance(0, 0.1 + 0.2 + 49.7)).toBe(1); // 49.99999999999999 になる
  });

  it('進んでいなければ0', () => {
    expect(beansForDistance(120, 120)).toBe(0);
  });
});

describe('beansForArrivals（首都に着くたびに5粒）', () => {
  it('着いた回数×5粒', () => {
    expect(beansForArrivals(3)).toBe(3 * GAME_CONFIG.beans.onArrival);
  });
});

describe('beansForSouvenirDuplicates（おみやげがかぶったら10粒）', () => {
  it('かぶった回数×10粒', () => {
    expect(beansForSouvenirDuplicates(2)).toBe(2 * GAME_CONFIG.beans.onDuplicateSouvenir);
  });
});

describe('sessionBeans（1回の作業でもらえる豆）', () => {
  it('移動の分と到着の分を合わせる', () => {
    expect(sessionBeans({ prevTotalKm: 30, newTotalKm: 130, arrivals: 1 })).toEqual({
      distance: 2,
      arrival: GAME_CONFIG.beans.onArrival,
      souvenir: 0,
      total: 2 + GAME_CONFIG.beans.onArrival,
    });
  });

  it('おみやげの分（かぶり・準備中）も合わせる（フェーズ6）', () => {
    expect(sessionBeans({ prevTotalKm: 0, newTotalKm: 10, arrivals: 2, souvenir: 20 })).toEqual({
      distance: 0,
      arrival: 2 * GAME_CONFIG.beans.onArrival,
      souvenir: 20,
      total: 2 * GAME_CONFIG.beans.onArrival + 20,
    });
  });
});
