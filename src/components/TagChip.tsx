import type { TagDisplay } from '../lib/tags';

/** タグを小さな札の形で表示する。削除したタグは灰色 */
export function TagChip({ tag }: { tag: TagDisplay }) {
  return (
    <span className={tag.deleted ? 'tag-chip is-deleted' : 'tag-chip'}>
      <span className="tag-dot" style={{ background: tag.color ?? undefined }} />
      {tag.name}
    </span>
  );
}
