import { useState } from 'react';
import type { Aura } from '../data/auras';
import { AuraPreview } from './AuraCanvas';
import { BoardingPass } from './BoardingPass';
import { RarityBadge } from './RarityBadge';

interface Props {
  aura: Aura;
  /** ガチャで出たか、かけらで交換したか */
  kind: 'gacha' | 'exchange';
  /** 初めて手に入れたか */
  isNew: boolean;
  /** かぶってもらったかけら */
  fragments: number;
  /** 空いていたので装備したか */
  equipped: boolean;
  onClose: () => void;
  /** 「もう1回引く」。引けないときは undefined */
  onAgain?: () => void;
}

/**
 * ガチャ・交換の結果。シークレットのときは専用の演出にする（SPEC §8.4）。
 * ガチャのときは、先に搭乗券を出し、半券を切るとオーラが出てくる（DESIGN.md §5.2）。光の色はレア度の色
 */
export function AuraResultDialog({ aura, kind, isNew, fragments, equipped, onClose, onAgain }: Props) {
  const secret = aura.rarity === 'SECRET';
  const [revealed, setRevealed] = useState(kind !== 'gacha');
  if (!revealed) return <BoardingPass secret={secret} onReveal={() => setRevealed(true)} />;

  let title = kind === 'exchange' ? '交換しました' : isNew ? 'NEW！' : 'もう持っていました';
  if (secret && isNew) title = 'シークレット！';

  return (
    <div className="dialog-backdrop" role="presentation">
      <div
        className={`dialog aura-result rarity-frame-${aura.rarity.toLowerCase()}${secret ? ' is-secret' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="aura-result-title"
      >
        <h2 id="aura-result-title" className="dialog-title">
          {title}
        </h2>
        {secret && isNew && <p className="aura-result-series">幻想郷シリーズ</p>}

        <div className={`aura-result-glow glow-${aura.rarity.toLowerCase()}`}>
          <AuraPreview aura={aura} className="aura-result-preview" />
        </div>

        <div className="aura-result-name">
          <RarityBadge rarity={aura.rarity} />
          <span>{aura.name}</span>
        </div>

        {!isNew && fragments > 0 && <p className="aura-result-note">かけらを {fragments} 個もらいました</p>}
        {equipped && <p className="aura-result-note">装備しました</p>}

        <div className="button-row">
          {onAgain && (
            <button type="button" className="btn btn-secondary btn-grow" onClick={onAgain}>
              もう1回引く
            </button>
          )}
          <button type="button" className="btn btn-primary btn-grow" onClick={onClose} autoFocus>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
