import { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { RARITY_LABELS } from '../data/auras';
import { ITEM_KIND_LABELS, type GachaItem } from '../data/gachaItems';
import { batchSummary, batchSummaryText, multiPullLabel, revealAllOrder, type DrawOutcome } from '../lib/gacha';
import { prefersReducedMotion } from './canvasUtils';
import { ItemIcon, ItemKindTag } from './ItemArt';
import { RarityBadge } from './RarityBadge';

interface Props {
  /** 引いた順の結果 */
  outcomes: ReadonlyArray<DrawOutcome>;
  /** 空いていたので自動で装備したもの（オーラ・枠。なければ空） */
  equipped: ReadonlyArray<GachaItem>;
  /** 下に足して出す文（おそろいがそろった・実績を達成した など。DESIGN-UPDATE-3） */
  notes?: ReadonlyArray<string>;
  /** いまの豆で、もう一度まとめて引ける回数（2回未満なら「もう一度」は出さない） */
  againCount: number;
  onAgain: () => void;
  onClose: () => void;
}

/**
 * まとめ引きの結果（DESIGN.md §11.1。B案）：搭乗券を2列に並べ、最初はすべて裏向き（行き先「？？？」）。
 * 1枚ずつ押すとめくれる。「全部めくる」はレア度の低い順にめくり、いちばんレア度の高い券を最後にする。
 * 上のほうを押すと、演出を飛ばして全部表にする。SR以上はめくるときにレア度の色で光り、シークレットは紫の夜空になる
 */
export function MultiGachaResult({ outcomes, equipped, notes = [], againCount, onAgain, onClose }: Props) {
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(() => new Set());
  const [sequencing, setSequencing] = useState(false);
  // 演出を飛ばしたときは、めくる動きも出さない
  const [instant, setInstant] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const allRevealed = revealed.size >= outcomes.length;

  function flip(index: number) {
    setRevealed((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
  }

  function skip() {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setSequencing(false);
    setInstant(true);
    setRevealed(new Set(outcomes.map((_, index) => index)));
  }

  function revealAll() {
    if (sequencing) return;
    if (prefersReducedMotion()) {
      skip();
      return;
    }
    const order = revealAllOrder(outcomes, revealed);
    const step = GAME_CONFIG.ui.multiRevealStepMs;
    setSequencing(true);
    order.forEach((index, i) => {
      const last = i === order.length - 1;
      // いちばんレア度の高い最後の1枚の前は、少し長く待つ
      const delay = (last && i > 0 ? i + 1 : i) * step;
      timers.current.push(
        window.setTimeout(() => {
          flip(index);
          if (last) setSequencing(false);
        }, delay),
      );
    });
  }

  const summary = batchSummary(outcomes);

  return (
    <div className="multi-result-backdrop" role="presentation">
      <div className="multi-result" role="alertdialog" aria-modal="true" aria-labelledby="multi-result-title">
        {/* 上のほう：押すと演出を飛ばして全部表にする */}
        <div className="multi-result-head" onClick={() => !allRevealed && skip()}>
          <h2 id="multi-result-title" className="dialog-title">
            搭乗券 {outcomes.length}枚
          </h2>
          <p className="multi-result-hint">
            {allRevealed ? '全部めくりました' : '券を押すとめくれます（ここを押すと、全部めくります）'}
          </p>
        </div>

        <div className="multi-passes-scroll">
          <ul className={instant ? 'multi-passes is-instant' : 'multi-passes'}>
            {outcomes.map((outcome, index) => (
              <li key={index}>
                <MiniPass outcome={outcome} index={index} revealed={revealed.has(index)} onFlip={() => flip(index)} />
              </li>
            ))}
          </ul>
        </div>

        <div className="multi-result-foot">
          {allRevealed ? (
            <>
              <p className="multi-result-summary" role="status">
                {batchSummaryText(summary)}
              </p>
              {equipped.map((item) => (
                <p key={item.id} className="multi-result-note">
                  {ITEM_KIND_LABELS[item.kind]}「{item.name}」を装備しました
                </p>
              ))}
              {notes.map((note) => (
                <p key={note} className="multi-result-note result-extra-note">
                  {note}
                </p>
              ))}
              <div className="button-row">
                {againCount >= 2 && (
                  <button type="button" className="btn btn-secondary btn-grow" onClick={onAgain}>
                    もう一度 {multiPullLabel(againCount)}
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-grow" onClick={onClose} autoFocus>
                  閉じる
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn btn-primary btn-block" onClick={revealAll} disabled={sequencing} autoFocus>
              全部めくる
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 1枚の搭乗券。裏は「行き先 ？？？」、表は絵・レア度・「オーラ」か「アイコン枠」の札・名前・「NEW!」か「かけら＋○」
 */
function MiniPass({ outcome, index, revealed, onFlip }: { outcome: DrawOutcome; index: number; revealed: boolean; onFlip: () => void }) {
  const { item, isNew, fragments } = outcome;
  const rarity = item.rarity.toLowerCase();
  const label = revealed
    ? `${ITEM_KIND_LABELS[item.kind]}「${item.name}」（${RARITY_LABELS[item.rarity]}）${isNew ? '、NEW' : `、かけら＋${fragments}`}`
    : `${index + 1}枚目の搭乗券をめくる`;
  return (
    <button
      type="button"
      className={`mini-pass pass-${rarity}${revealed ? ' is-revealed' : ''}`}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onFlip();
      }}
    >
      <span className="mini-pass-inner">
        <span className="mini-pass-face mini-pass-back" aria-hidden="true">
          <span className="mini-pass-band">そらまめ航空</span>
          <span className="mini-pass-body">
            <span className="mini-pass-label">行き先</span>
            <span className="mini-pass-dest">？？？</span>
          </span>
        </span>
        <span className="mini-pass-face mini-pass-front" aria-hidden="true">
          {/* 表の中身は、めくってから出す（めくる前に名前がわからないように） */}
          {revealed && (
            <>
              <ItemIcon item={item} className="mini-pass-icon" />
              <span className="mini-pass-info">
                <span className="mini-pass-tags">
                  <RarityBadge rarity={item.rarity} />
                  <ItemKindTag kind={item.kind} />
                </span>
                <span className="mini-pass-name">{item.name}</span>
                <span className={isNew ? 'mini-pass-new' : 'mini-pass-fragments'}>{isNew ? 'NEW!' : `かけら＋${fragments}`}</span>
              </span>
            </>
          )}
        </span>
      </span>
    </button>
  );
}
