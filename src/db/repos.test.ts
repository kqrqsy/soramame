import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addPreset, deletePreset, movePreset } from './presetsRepo';
import { addTag, deleteTag, moveTag, renameTag, setTagColor } from './tagsRepo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function visibleTagNames() {
  const tags = await db.tags.orderBy('order').toArray();
  return tags.filter((t) => t.deletedAt === null).map((t) => t.name);
}

async function tagByName(name: string) {
  const tag = (await db.tags.toArray()).find((t) => t.name === name && t.deletedAt === null);
  if (!tag?.id) throw new Error(`タグ「${name}」が見つかりません`);
  return tag;
}

async function presetMinutes() {
  return (await db.countdownPresets.orderBy('order').toArray()).map((p) => p.minutes);
}

describe('タグの管理', () => {
  it('新しいタグを作ると、いちばん下に追加される', async () => {
    expect(await addTag('筋トレ', '#e8735a')).toBeNull();
    expect(await visibleTagNames()).toEqual(['勉強', '研究', '読書', '筋トレ']);
  });

  it('名前の前後の空白は取って保存する', async () => {
    await addTag('  筋トレ ', '#e8735a');
    expect(await visibleTagNames()).toContain('筋トレ');
  });

  it('同じ名前のタグは作れない', async () => {
    expect(await addTag('勉強', '#e8735a')).toBe('duplicate');
    expect(await visibleTagNames()).toEqual(['勉強', '研究', '読書']);
  });

  it('名前を変えられる', async () => {
    const tag = await tagByName('研究');
    expect(await renameTag(tag.id!, '卒論')).toBeNull();
    expect(await visibleTagNames()).toEqual(['勉強', '卒論', '読書']);
  });

  it('ほかのタグと同じ名前には変えられない', async () => {
    const tag = await tagByName('研究');
    expect(await renameTag(tag.id!, '読書')).toBe('duplicate');
    expect(await visibleTagNames()).toEqual(['勉強', '研究', '読書']);
  });

  it('色を変えられる', async () => {
    const tag = await tagByName('勉強');
    await setTagColor(tag.id!, '#d773a8');
    expect((await db.tags.get(tag.id!))?.color).toBe('#d773a8');
  });

  it('並べ替えられる', async () => {
    const tag = await tagByName('読書');
    await moveTag(tag.id!, -1);
    expect(await visibleTagNames()).toEqual(['勉強', '読書', '研究']);
  });

  it('削除すると選択肢から消えるが、データは残る（過去の記録のため）', async () => {
    const tag = await tagByName('研究');
    await deleteTag(tag.id!, 1000);
    expect(await visibleTagNames()).toEqual(['勉強', '読書']);
    expect((await db.tags.get(tag.id!))?.deletedAt).toBe(1000);
  });

  it('削除したタグと同じ名前で、新しいタグを作れる', async () => {
    const tag = await tagByName('研究');
    await deleteTag(tag.id!, 1000);
    expect(await addTag('研究', '#7cb85c')).toBeNull();
    expect(await visibleTagNames()).toEqual(['勉強', '読書', '研究']);
  });

  it('削除したタグを飛ばして並べ替える', async () => {
    const middle = await tagByName('研究');
    await deleteTag(middle.id!, 1000);
    const last = await tagByName('読書');
    await moveTag(last.id!, -1);
    expect(await visibleTagNames()).toEqual(['読書', '勉強']);
  });
});

describe('カウントダウンのプリセットの管理', () => {
  it('追加すると、いちばん下に並ぶ', async () => {
    expect(await addPreset(90)).toBeNull();
    expect(await presetMinutes()).toEqual([25, 50, 90]);
  });

  it('同じ時間は追加できない', async () => {
    expect(await addPreset(25)).toBe('duplicate');
    expect(await presetMinutes()).toEqual([25, 50]);
  });

  it('並べ替えられる', async () => {
    const fifty = (await db.countdownPresets.toArray()).find((p) => p.minutes === 50)!;
    await movePreset(fifty.id!, -1);
    expect(await presetMinutes()).toEqual([50, 25]);
  });

  it('削除できる（初期プリセットも消せる）', async () => {
    const first = (await db.countdownPresets.toArray()).find((p) => p.minutes === 25)!;
    await deletePreset(first.id!);
    expect(await presetMinutes()).toEqual([50]);
  });
});
