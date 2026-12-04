import { describe, expect, it } from 'vitest';
import { postmarkDate, postmarkLines } from './Postmark';

describe('消印の首都名の分け方（DESIGN.md §5.1）', () => {
  it('短い名前・空白のない名前は1行', () => {
    expect(postmarkLines('Seoul')).toEqual(['Seoul']);
    expect(postmarkLines('Ouagadougou')).toEqual(['Ouagadougou']);
  });

  it('長い名前は、長いほうの行がいちばん短くなる空白で2行に分ける', () => {
    expect(postmarkLines('Sri Jayewardenepura Kotte')).toEqual(['Sri Jayewardenepura', 'Kotte']);
    expect(postmarkLines('Bandar Seri Begawan')).toEqual(['Bandar Seri', 'Begawan']);
    expect(postmarkLines('Andorra la Vella')).toEqual(['Andorra', 'la Vella']);
  });
});

describe('postmarkDate（消印の日付。ハガキと同じ、着いた首都の現地の日付）', () => {
  // 2026-12-04 12:39（UTC）＝ 日本 21:39、トンガ（UTC+13）では 12/5 1:39
  const at = Date.UTC(2026, 11, 4, 12, 39);

  it('現地の時差で日付を出す（日本ではまだ12/4でも、トンガでは12/5）', () => {
    expect(postmarkDate(at, 13 * 3600)).toBe('2026/12/5');
    expect(postmarkDate(at, 9 * 3600)).toBe('2026/12/4');
  });

  it('朝4:00の区切りは使わない（現地の暦の日付のまま）', () => {
    // 日本時間 12/5 1:00（UTC 12/4 16:00）は、区切りでは12/4の日だが、消印は12/5
    expect(postmarkDate(Date.UTC(2026, 11, 4, 16, 0), 9 * 3600)).toBe('2026/12/5');
  });
});
