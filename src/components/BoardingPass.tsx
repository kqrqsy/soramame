import { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { prefersReducedMotion } from './canvasUtils';

interface Props {
  /** シークレットか（行き先が「幻想郷」と出る。DESIGN.md §5.2） */
  secret: boolean;
  /** 搭乗券を開いて、オーラを出す */
  onReveal: () => void;
}

/**
 * ガチャを引いたときの搭乗券（DESIGN.md §5.2。B案）。
 * 上の赤い帯に「そらまめ航空 搭乗券」、本体に「行き先：？？？」、右に切り取り線（ミシン目）と半券。
 * 半券を押す（または右へなぞる）と、ミシン目から切れてオーラが出てくる。画面のほかのところを押すと、演出を飛ばして結果を出す
 */
export function BoardingPass({ secret, onReveal }: Props) {
  const [torn, setTorn] = useState(false);
  const swipeStart = useRef<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function tear() {
    if (torn) return;
    setTorn(true);
    // 「視差効果を減らす」のときは、待たずに出す
    const wait = prefersReducedMotion() ? 0 : GAME_CONFIG.ui.ticketTearMs;
    timer.current = window.setTimeout(onReveal, wait);
  }

  return (
    <div className="dialog-backdrop boarding-backdrop" role="presentation" onClick={() => !torn && onReveal()}>
      <div
        className={`boarding-pass theme-paper${torn ? ' is-torn' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="boarding-title"
        aria-describedby="boarding-hint"
      >
        <div className="boarding-main">
          <div id="boarding-title" className="boarding-band">
            そらまめ航空 搭乗券
          </div>
          <div className="boarding-body">
            <span className="boarding-label">行き先</span>
            <span className={secret ? 'boarding-dest is-secret' : 'boarding-dest'}>{secret ? '幻想郷' : '？？？'}</span>
            <p id="boarding-hint" className="boarding-hint">
              半券を切ると出発します
            </p>
          </div>
        </div>
        <button
          type="button"
          className="boarding-stub"
          aria-label="半券を切って、オーラを見る"
          autoFocus
          onClick={(event) => {
            event.stopPropagation();
            tear();
          }}
          onPointerDown={(event) => {
            swipeStart.current = event.clientX;
          }}
          onPointerMove={(event) => {
            if (swipeStart.current !== null && event.clientX - swipeStart.current > GAME_CONFIG.ui.ticketSwipePx) {
              swipeStart.current = null;
              tear();
            }
          }}
          onPointerUp={() => {
            swipeStart.current = null;
          }}
        >
          <span className="boarding-stub-text">半券</span>
        </button>
      </div>
    </div>
  );
}
