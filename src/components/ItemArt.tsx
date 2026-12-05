/**
 * ガチャから出るもの（オーラ・アイコン枠）の絵（DESIGN-UPDATE-2 §6）。
 * オーラは動く粒の見本、枠は丸いアイコンに付けた見本で見せる。
 */
import type { Frame } from '../data/frames';
import { ITEM_KIND_LABELS, type GachaItem, type ItemKind } from '../data/gachaItems';
import { characterArtUrl, useCurrentCharacter } from '../hooks/useCharacters';
import { AuraIcon, AuraPreview } from './AuraCanvas';
import { FrameBadge } from './FrameArt';

/**
 * 枠の見本：使っているキャラのアイコンのまわりに付けて見せる。
 * そらまめを使っているときは、灰色の丸のまわりに付け、「そらまめには枠は付きません」と小さく出す（DESIGN-UPDATE-2 §6.1）
 */
export function FramePreview({ frame, className }: { frame: Frame; className?: string }) {
  const character = useCurrentCharacter();
  const original = character.id === null;
  const url = original ? null : characterArtUrl(character, 'icon');
  return (
    <div className={className ? `aura-stage frame-stage ${className}` : 'aura-stage frame-stage'}>
      <FrameBadge frame={frame} imageUrl={url} className="frame-stage-badge" />
      {original && <p className="frame-stage-note">そらまめには枠は付きません</p>}
    </div>
  );
}

/** 大きな見本（ガチャの結果・装備中・くわしく見る） */
export function ItemPreview({ item, className }: { item: GachaItem; className?: string }) {
  return item.kind === 'aura' ? (
    <AuraPreview aura={item.aura} className={className} />
  ) : (
    <FramePreview frame={item.frame} className={className} />
  );
}

/** 一覧に出す小さな絵。枠は灰色の丸に付けて見せる */
export function ItemIcon({ item, className }: { item: GachaItem; className?: string }) {
  return item.kind === 'aura' ? (
    <AuraIcon aura={item.aura} className={className} />
  ) : (
    <span className={className ? `aura-icon frame-icon ${className}` : 'aura-icon frame-icon'} aria-hidden="true">
      <FrameBadge frame={item.frame} animate={false} className="frame-icon-badge" />
    </span>
  );
}

/** 「オーラ」「アイコン枠」の小さな札（ガチャの結果の券など。DESIGN-UPDATE-2 §6.3） */
export function ItemKindTag({ kind }: { kind: ItemKind }) {
  return <span className={`item-kind-tag kind-${kind}`}>{ITEM_KIND_LABELS[kind]}</span>;
}
