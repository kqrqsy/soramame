import type { GachaItem } from '../data/gachaItems';
import { ItemKindTag, ItemPreview } from './ItemArt';
import { RarityBadge } from './RarityBadge';

interface Props {
  item: GachaItem;
  /** 手に入れた回数（かぶりも含む） */
  count: number;
  equipped: boolean;
  /** おそろいの相手の案内（「○○と一緒に装備すると『春そろい』」。DESIGN-UPDATE-3 §2.3）。なければ null */
  pairHint?: string | null;
  onEquip: () => void;
  onUnequip: () => void;
  onClose: () => void;
}

/** 持っているオーラ・アイコン枠の見本と、装備の切り替え */
export function AuraDetailDialog({ item, count, equipped, pairHint = null, onEquip, onUnequip, onClose }: Props) {
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`dialog aura-result rarity-frame-${item.rarity.toLowerCase()}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aura-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="aura-result-name">
          <RarityBadge rarity={item.rarity} />
          <ItemKindTag kind={item.kind} />
          <h2 id="aura-detail-title" className="aura-detail-title">
            {item.name}
          </h2>
        </div>

        <ItemPreview item={item} className="aura-result-preview" />

        <p className="aura-result-note">手に入れた回数：{count}回</p>
        {pairHint && <p className="aura-result-note pair-hint">{pairHint}</p>}

        <div className="button-row">
          <button type="button" className="btn btn-secondary btn-grow" onClick={onClose}>
            閉じる
          </button>
          {equipped ? (
            <button type="button" className="btn btn-secondary btn-grow" onClick={onUnequip}>
              外す
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-grow" onClick={onEquip} autoFocus>
              装備する
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
