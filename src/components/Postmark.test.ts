import { describe, expect, it } from 'vitest';
import { postmarkLines } from './Postmark';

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
