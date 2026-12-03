import type { Aura } from '../data/auras';
import { AuraPreview } from './AuraCanvas';
import { RarityBadge } from './RarityBadge';

interface Props {
  aura: Aura;
  /** 手に入れた回数（かぶりも含む） */
  count: number;
  equipped: boolean;
  onEquip: () => void;
  onUnequip: () => void;
  onClose: () => void;
}

/** 持っているオーラの見本と、装備の切り替え */
export function AuraDetailDialog({ aura, count, equipped, onEquip, onUnequip, onClose }: Props) {
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`dialog aura-result rarity-frame-${aura.rarity.toLowerCase()}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aura-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="aura-result-name">
          <RarityBadge rarity={aura.rarity} />
          <h2 id="aura-detail-title" className="aura-detail-title">
            {aura.name}
          </h2>
        </div>

        <AuraPreview aura={aura} className="aura-result-preview" />

        <p className="aura-result-note">手に入れた回数：{count}回</p>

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
