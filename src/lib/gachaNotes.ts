/**
 * ガチャ・かけらの交換の結果の画面に、下に足して出す文（DESIGN-UPDATE-3 §2.3・§3.2）。
 * - 新しく手に入れたもので、ある組のオーラと枠が両方そろった：「おそろいがそろいました：春そろい（両方を装備すると称号）」
 * - コレクションの実績を新しく達成した：「実績達成！ 称号『オーラ博士』が選べます」（作業の終わりではないため、ここで知らせる）
 */
import { collectionsCompletedBy } from './achievements';
import { setsCompletedBy } from './sets';

/** before：引く前に持っていたものの id、after：引いたあとに持っているものの id */
export function gachaNotes(before: ReadonlySet<string>, after: ReadonlySet<string>): string[] {
  return [
    ...setsCompletedBy(before, after).map((set) => `おそろいがそろいました：${set.name}（両方を装備すると称号）`),
    ...collectionsCompletedBy(before, after).map((def) => `実績達成！ 称号『${def.title}』が選べます`),
  ];
}
