/**
 * タグの決まりごと（SPEC §4.6）
 * - 1セッションにつきタグは1つ。タグなしでもよい
 * - 同じ名前のタグは作れない（削除したタグとは比べない）
 * - 削除したタグは選択肢から消えるが、過去の記録には記録時の名前で残る
 */
import { GAME_CONFIG } from '../config/gameConfig';

export interface Tag {
  id?: number;
  name: string;
  color: string;
  order: number;
  /** 削除した日時。削除していなければ null */
  deletedAt: number | null;
}

export type TagNameError = 'empty' | 'tooLong' | 'duplicate';

export const TAG_NAME_ERROR_MESSAGES: Record<TagNameError, string> = {
  empty: 'タグ名を入力してください',
  tooLong: `タグ名は${GAME_CONFIG.tag.nameMaxLength}文字までです`,
  duplicate: '同じ名前のタグがすでにあります',
};

/** 保存するときのタグ名（前後の空白を取る） */
export function normalizeTagName(name: string): string {
  return name.trim();
}

/** 同じ名前かどうかを比べるための形（全角・半角、大文字・小文字の違いをなくす） */
function comparableName(name: string): string {
  return normalizeTagName(name).normalize('NFKC').toLowerCase();
}

/**
 * タグ名をチェックする。問題なければ null。
 * selfId：名前を変えるときの、そのタグ自身の id（自分とは比べない）
 */
export function validateTagName(name: string, tags: ReadonlyArray<Tag>, selfId?: number): TagNameError | null {
  const normalized = normalizeTagName(name);
  if (normalized === '') return 'empty';
  if ([...normalized].length > GAME_CONFIG.tag.nameMaxLength) return 'tooLong';

  const target = comparableName(normalized);
  const duplicated = tags.some(
    (t) => t.deletedAt === null && t.id !== selfId && comparableName(t.name) === target,
  );
  return duplicated ? 'duplicate' : null;
}

/** 選択肢に出すタグ（削除したものを除き、並び順どおり） */
export function visibleTags(tags: ReadonlyArray<Tag>): Tag[] {
  return tags.filter((t) => t.deletedAt === null).sort((a, b) => a.order - b.order);
}

/** 記録に表示するタグの名前と色 */
export interface TagDisplay {
  name: string;
  /** 削除したタグは色なし（灰色で表示する） */
  color: string | null;
  deleted: boolean;
}

/**
 * 記録に表示するタグを決める。
 * 今あるタグは今の名前と色、削除したタグは記録したときの名前で表示する。
 */
export function tagDisplay(
  tagId: number | null,
  tagNameSnapshot: string | null,
  tagsById: ReadonlyMap<number, Tag>,
): TagDisplay | null {
  if (tagId === null) return null;
  const tag = tagsById.get(tagId);
  if (tag && tag.deletedAt === null) {
    return { name: tag.name, color: tag.color, deleted: false };
  }
  return { name: tagNameSnapshot ?? '（削除したタグ）', color: null, deleted: true };
}
