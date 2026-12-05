import { useState } from 'react';
import type { GachaItem } from '../data/gachaItems';
import { BoardingPass } from './BoardingPass';
import { ItemKindTag, ItemPreview } from './ItemArt';
import { RarityBadge } from './RarityBadge';

interface Props {
  /** 出たもの（オーラかアイコン枠） */
  item: GachaItem;
  /** ガチャで出たか、かけらで交換したか */
  kind: 'gacha' | 'exchange';
  /** 初めて手に入れたか */
  isNew: boolean;
  /** かぶってもらったかけら */
  fragments: number;
  /** 空いていたので装備したか */
  equipped: boolean;
  /** 下に足して出す文（おそろいがそろった・実績を達成した など。DESIGN-UPDATE-3） */
  notes?: ReadonlyArray<string>;
  onClose: () => void;
  /** 「もう1回引く」。引けないときは undefined */
  onAgain?: () => void;
}

/**
 * ガチャ・交換の結果。シークレットのときは専用の演出にする（SPEC §8.4）。
 * ガチャのときは、先に搭乗券を出し、半券を切るとオーラ・枠が出てくる（DESIGN.md §5.2）。光の色はレア度の色。
 * 「オーラ」か「アイコン枠」かを小さな札で出す（DESIGN-UPDATE-2 §6.3）
 */
export function AuraResultDialog({ item, kind, isNew, fragments, equipped, notes = [], onClose, onAgain }: Props) {
  const secret = item.rarity === 'SECRET';
  const [revealed, setRevealed] = useState(kind !== 'gacha');
  if (!revealed) return <BoardingPass secret={secret} onReveal={() => setRevealed(true)} />;

  let title = kind === 'exchange' ? '交換しました' : isNew ? 'NEW！' : 'もう持っていました';
  if (secret && isNew) title = 'シークレット！';

  return (
    <div className="dialog-backdrop" role="presentation">
      <div
        className={`dialog aura-result rarity-frame-${item.rarity.toLowerCase()}${secret ? ' is-secret' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="aura-result-title"
      >
        <h2 id="aura-result-title" className="dialog-title">
          {title}
        </h2>
        {secret && isNew && <p className="aura-result-series">幻想郷シリーズ</p>}

        <div className={`aura-result-glow glow-${item.rarity.toLowerCase()}`}>
          <ItemPreview item={item} className="aura-result-preview" />
        </div>

        <div className="aura-result-name">
          <RarityBadge rarity={item.rarity} />
          <ItemKindTag kind={item.kind} />
          <span>{item.name}</span>
        </div>

        {!isNew && fragments > 0 && <p className="aura-result-note">かけらを {fragments} 個もらいました</p>}
        {equipped && <p className="aura-result-note">装備しました</p>}
        {notes.map((note) => (
          <p key={note} className="aura-result-note result-extra-note">
            {note}
          </p>
        ))}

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
