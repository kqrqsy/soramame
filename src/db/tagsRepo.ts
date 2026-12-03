/**
 * タグの保存・変更（SPEC §4.6）
 * 名前のチェックに引っかかったときは、エラーの種類を返す（問題なければ null）。
 */
import { moveItem, nextOrder } from '../lib/order';
import { normalizeTagName, validateTagName, visibleTags, type TagNameError } from '../lib/tags';
import { db } from './db';

/** タグを作る（いちばん下に追加） */
export async function addTag(name: string, color: string): Promise<TagNameError | null> {
  return db.transaction('rw', db.tags, async () => {
    const tags = await db.tags.toArray();
    const error = validateTagName(name, tags);
    if (error) return error;
    await db.tags.add({
      name: normalizeTagName(name),
      color,
      order: nextOrder(visibleTags(tags)),
      deletedAt: null,
    });
    return null;
  });
}

/** タグの名前を変える */
export async function renameTag(id: number, name: string): Promise<TagNameError | null> {
  return db.transaction('rw', db.tags, async () => {
    const tags = await db.tags.toArray();
    const error = validateTagName(name, tags, id);
    if (error) return error;
    await db.tags.update(id, { name: normalizeTagName(name) });
    return null;
  });
}

/** タグの色を変える */
export async function setTagColor(id: number, color: string): Promise<void> {
  await db.tags.update(id, { color });
}

/** タグをひとつ上（-1）またはひとつ下（+1）へ動かす */
export async function moveTag(id: number, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', db.tags, async () => {
    const changes = moveItem(visibleTags(await db.tags.toArray()), id, direction);
    if (!changes) return;
    await Promise.all(changes.map(({ id: tagId, order }) => db.tags.update(tagId, { order })));
  });
}

/**
 * タグを削除する。
 * 過去の記録に名前を残すため、データは消さずに「削除した日時」を付ける。
 */
export async function deleteTag(id: number, now = Date.now()): Promise<void> {
  await db.tags.update(id, { deletedAt: now });
}
