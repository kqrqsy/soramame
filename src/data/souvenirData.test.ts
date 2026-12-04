import { describe, expect, it } from 'vitest';
import { ALL_SOUVENIRS, SOUVENIRS, souvenirById, souvenirFor, souvenirsOfCountry } from './souvenirData';
import { COUNTRIES, ROUTE, countryOfCapital } from './world';

/** 説明文の長さの上限（図鑑で2行ほどに収まるように） */
const DESCRIPTION_MAX = 40;

describe('souvenirs.json の形（SPEC §18.2）', () => {
  it('ルートで回る国には、★1〜★3が1つずつある', () => {
    const codes = new Set(ROUTE.stops.map((id) => countryOfCapital(id)?.code));
    for (const code of codes) {
      const stars = ALL_SOUVENIRS.filter((s) => s.country === code)
        .map((s) => s.star)
        .sort();
      expect(stars, `${code} のおみやげ`).toEqual([1, 2, 3]);
    }
  });

  it('国コードは、国データにある国', () => {
    const codes = new Set(COUNTRIES.map((c) => c.code));
    for (const s of ALL_SOUVENIRS) expect(codes.has(s.country), s.id).toBe(true);
  });

  it('ID は「国コード（小文字）-★」で、重ならない', () => {
    const ids = ALL_SOUVENIRS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of ALL_SOUVENIRS) expect(s.id).toBe(`${s.country.toLowerCase()}-${s.star}`);
  });

  it('名前と説明があり、説明は短い', () => {
    for (const s of ALL_SOUVENIRS) {
      expect(s.name.trim(), s.id).not.toBe('');
      expect(s.description.trim(), s.id).not.toBe('');
      expect(s.description.length, `${s.id} の説明の長さ`).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
  });

  it('出典のURL（https）・ページ名・確認した日と、verified がある', () => {
    for (const s of ALL_SOUVENIRS) {
      expect(s.source.url, s.id).toMatch(/^https:\/\//);
      expect(s.source.title.trim(), s.id).not.toBe('');
      expect(s.source.checkedAt, s.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof s.verified, s.id).toBe('boolean');
    }
  });
});

describe('アプリに出すおみやげ（SPEC §18.1：verified: false は出さない）', () => {
  it('SOUVENIRS は確認済みのものだけ', () => {
    expect(SOUVENIRS.every((s) => s.verified)).toBe(true);
    expect(SOUVENIRS.length).toBe(ALL_SOUVENIRS.filter((s) => s.verified).length);
  });

  it('souvenirFor・souvenirById は、確認済みのものだけを返す', () => {
    for (const s of ALL_SOUVENIRS) {
      expect(souvenirFor(s.country, s.star)?.id, s.id).toBe(s.verified ? s.id : undefined);
      expect(souvenirById(s.id)?.id, s.id).toBe(s.verified ? s.id : undefined);
    }
  });

  it('souvenirsOfCountry は★1〜★3の順に並べ、確認できていない★は undefined', () => {
    const list = souvenirsOfCountry('KR');
    expect(list).toHaveLength(3);
    list.forEach((s, i) => {
      const raw = ALL_SOUVENIRS.find((r) => r.country === 'KR' && r.star === i + 1)!;
      expect(s?.id).toBe(raw.verified ? raw.id : undefined);
    });
  });
});
