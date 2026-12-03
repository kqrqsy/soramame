/**
 * カウントダウンのプリセットの保存・変更（SPEC §4.1）
 */
import { moveItem, nextOrder } from '../lib/order';
import { validateNewPreset } from '../lib/presets';
import { db } from './db';

/** プリセットを追加する（いちばん下に追加）。同じ時間がすでにあれば 'duplicate' */
export async function addPreset(minutes: number): Promise<'duplicate' | null> {
  return db.transaction('rw', db.countdownPresets, async () => {
    const presets = await db.countdownPresets.toArray();
    const error = validateNewPreset(minutes, presets);
    if (error) return error;
    await db.countdownPresets.add({ minutes, order: nextOrder(presets) });
    return null;
  });
}

/** プリセットを削除する */
export async function deletePreset(id: number): Promise<void> {
  await db.countdownPresets.delete(id);
}

/** プリセットをひとつ上（-1）またはひとつ下（+1）へ動かす */
export async function movePreset(id: number, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', db.countdownPresets, async () => {
    const changes = moveItem(await db.countdownPresets.toArray(), id, direction);
    if (!changes) return;
    await Promise.all(changes.map(({ id: presetId, order }) => db.countdownPresets.update(presetId, { order })));
  });
}
