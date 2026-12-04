import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';

interface Props {
  children: ReactNode;
  /** 押し続けて、最後までいったとき */
  onComplete: () => void;
  /** 途中で離したときに小さく出す文 */
  hint: string;
  className?: string;
}

/**
 * 長押しで決まるボタン（DESIGN.md §4.3「長押しで終了」）。
 * 0.8秒（gameConfig の ui.longPressMs）押し続けると onComplete。押している間、ボタンの中が左から金色で満ちていく。
 * 途中で指を離すと取り消し、hint（例：「長押しで終了します」）を小さく出す。
 * キーボードでは Enter・スペースを押し続ける
 */
export function LongPressButton({ children, onComplete, hint, className }: Props) {
  const [pressing, setPressing] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const hintTimer = useRef<number | undefined>(undefined);
  const completed = useRef(false);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(hintTimer.current);
    },
    [],
  );

  function start() {
    if (timer.current !== undefined) return;
    completed.current = false;
    setPressing(true);
    setShowHint(false);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      completed.current = true;
      setPressing(false);
      onComplete();
    }, GAME_CONFIG.ui.longPressMs);
  }

  function cancel() {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setPressing(false);
    if (completed.current) return;
    setShowHint(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setShowHint(false), GAME_CONFIG.ui.longPressHintMs);
  }

  const style = { '--long-press-ms': `${GAME_CONFIG.ui.longPressMs}ms` } as CSSProperties;
  return (
    <div className="long-press">
      <button
        type="button"
        className={`${className ?? ''} long-press-button${pressing ? ' is-pressing' : ''}`}
        style={style}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          // 指が少しずれても押し続けていることにする（取れなくても長押しはできる）
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // 何もしない
          }
          start();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onKeyDown={(event) => {
          if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
            event.preventDefault();
            start();
          }
        }}
        onKeyUp={(event) => {
          if (event.key === 'Enter' || event.key === ' ') cancel();
        }}
        onBlur={cancel}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span className="long-press-fill" aria-hidden="true" />
        <span className="long-press-label">{children}</span>
      </button>
      <p className={showHint ? 'long-press-hint is-shown' : 'long-press-hint'} role="status">
        {showHint ? hint : ''}
      </p>
    </div>
  );
}
