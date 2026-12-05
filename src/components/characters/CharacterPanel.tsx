import { GAME_CONFIG } from '../../config/gameConfig';
import { useState } from 'react';
import { setCurrentCharacterId, unlockCharacter } from '../../db/characterRepo';
import { characterArtUrl, ORIGINAL_CHARACTER, useCharacters, type CharacterArt } from '../../hooks/useCharacters';
import { useWallet } from '../../hooks/useWallet';
import { unlockCost } from '../../lib/character';
import { safely } from '../../lib/safely';
import { Icon } from '../Icon';
import { CharacterForm } from './CharacterForm';
import { HelpTip } from '../HelpTip';

/** 登録・変更の画面を開いているとき、どのキャラか（新しく登録するときは null） */
type Editing = { characterId: number | null } | null;

/**
 * キャラの一覧（オーラの画面の「キャラ」。SPEC §9）：切り替え・登録・豆で解放・変更。
 * 仮キャラ「そらまめ」は最初から使える。登録したキャラは、最初の1人だけ無料で、2人目からは豆で解放する。
 */
export function CharacterPanel() {
  const { registered, current, unlockCount } = useCharacters();
  const wallet = useWallet();
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);

  const beans = wallet?.beans ?? 0;
  const nextCost = unlockCount === undefined ? undefined : unlockCost(unlockCount);

  async function handleUse(art: CharacterArt) {
    await safely(() => setCurrentCharacterId(art.id));
  }

  async function handleUnlock(art: CharacterArt) {
    if (art.id === null || nextCost === undefined) return;
    if (!window.confirm(`豆${nextCost.toLocaleString()}粒で「${art.name}」を解放しますか？`)) return;
    setBusy(true);
    await safely(async () => {
      const result = await unlockCharacter(art.id!);
      if (!result.ok && result.reason === 'notEnoughBeans') window.alert('豆が足りません');
    });
    setBusy(false);
  }

  return (
    <div className="character-panel">
      <div className="card character-current">
        <img draggable={false} className="character-current-icon" src={characterArtUrl(current, 'icon')} alt="" />
        <div>
          <div className="card-label">
            いまのキャラ
            <HelpTip label="キャラ" text="作業中の地図・休憩・到着・ハガキに出ます。" />
          </div>
          <p className="character-current-name">{current.name}</p>
        </div>
      </div>

      <div className="card">
        <h2 className="section-title">キャラ</h2>
        <ul className="character-list">
          <CharacterItem
            art={ORIGINAL_CHARACTER}
            note="はじめからいるキャラ"
            isCurrent={current.id === null}
            onUse={() => void handleUse(ORIGINAL_CHARACTER)}
          />
          {registered?.map((art) => (
            <CharacterItem
              key={art.id}
              art={art}
              note={art.unlocked ? '解放済み' : 'まだ解放していません'}
              isCurrent={current.id === art.id}
              unlock={
                !art.unlocked && nextCost !== undefined
                  ? { cost: nextCost, affordable: beans >= nextCost && !busy, onUnlock: () => void handleUnlock(art) }
                  : undefined
              }
              onUse={() => void handleUse(art)}
              onEdit={() => setEditing({ characterId: art.id })}
            />
          ))}
        </ul>

        <button type="button" className="btn btn-primary btn-block" onClick={() => setEditing({ characterId: null })}>
          キャラを登録する
        </button>
        {nextCost !== undefined && (
          <p className="card-note">
            {nextCost === 0 ? '最初の1人は無料で解放できます' : `次の解放は 豆${nextCost.toLocaleString()}粒`}
            <HelpTip
              label="キャラの解放"
              text={`最初に登録した1人は無料。2人目は${GAME_CONFIG.characterUnlock.baseCost}粒で、1人ごとに${GAME_CONFIG.characterUnlock.step}粒ずつ上がります。`}
            />
          </p>
        )}
      </div>

      <p className="character-notice">
        キャラの画像は、自分のスマホから読み込んで登録します。画像はこのスマホの中だけに保存され、アプリには入っていません。
      </p>

      {editing && <CharacterForm characterId={editing.characterId} onClose={() => setEditing(null)} />}
    </div>
  );
}

interface ItemProps {
  art: CharacterArt;
  note: string;
  isCurrent: boolean;
  /** まだ解放していないときの、解放の豆 */
  unlock?: { cost: number; affordable: boolean; onUnlock: () => void };
  onUse: () => void;
  /** 登録したキャラだけ、変更できる */
  onEdit?: () => void;
}

function CharacterItem({ art, note, isCurrent, unlock, onUse, onEdit }: ItemProps) {
  return (
    <li className={`character-item${isCurrent ? ' is-current' : ''}${art.unlocked ? '' : ' is-locked'}`}>
      <img draggable={false} className="character-item-icon" src={characterArtUrl(art, 'icon')} alt="" />
      <span className="character-item-body">
        <span className="character-item-name">{art.name}</span>
        <span className="character-item-note">{note}</span>
      </span>
      <span className="character-item-actions">
        {isCurrent && <span className="character-item-badge">使用中</span>}
        {!isCurrent && art.unlocked && (
          <button type="button" className="btn btn-secondary btn-small" onClick={onUse}>
            使う
          </button>
        )}
        {unlock && (
          <button type="button" className="btn btn-primary btn-small" onClick={unlock.onUnlock} disabled={!unlock.affordable}>
            <Icon name="bean" size={16} />
            {unlock.cost.toLocaleString()}粒で解放
          </button>
        )}
        {onEdit && (
          <button type="button" className="icon-btn" aria-label={`${art.name}を変更`} onClick={onEdit}>
            <Icon name="edit" size={18} />
          </button>
        )}
      </span>
    </li>
  );
}
