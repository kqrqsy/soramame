/**
 * 並べ替えの計算（タグ・プリセットで共通）。
 * 並び順は order の小さい順。
 */

interface Ordered {
  id?: number;
  order: number;
}

/**
 * 項目をひとつ上（-1）またはひとつ下（+1）へ動かした後の並び順を返す。
 * すべての項目の order を 0, 1, 2… に振り直したものを返す。
 * それ以上動かせないときは null。
 */
export function moveItem(
  items: ReadonlyArray<Ordered>,
  id: number,
  direction: -1 | 1,
): Array<{ id: number; order: number }> | null {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= sorted.length) return null;

  const moving = sorted[index]!;
  sorted[index] = sorted[target]!;
  sorted[target] = moving;
  return sorted.map((item, i) => ({ id: item.id!, order: i }));
}

/** 末尾に追加するときの order */
export function nextOrder(items: ReadonlyArray<{ order: number }>): number {
  if (items.length === 0) return 0;
  return Math.max(...items.map((item) => item.order)) + 1;
}
