import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon';

interface Props {
  /** 押すと出す説明（1〜2行） */
  text: string;
  /** 読み上げ用の、何の説明か（例：「豆について」） */
  label: string;
  /** 「？」のかわりに出す、小さな札の文字（例：「おそろい」。DESIGN-UPDATE-3 §2.3） */
  tag?: string;
  className?: string;
}

/**
 * 小さな「？」ボタン（DESIGN.md §3.3）。押すと1〜2行の説明を出し、もう一度押すか、ほかのところを押すと閉じる。
 * 画面に長い説明文を置くかわりに使う（くわしい説明は「使い方」の画面にある）
 */
export function HelpTip({ text, label, tag, className }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span className={className ? `help-tip ${className}` : 'help-tip'} ref={ref}>
      <button
        type="button"
        className={tag ? 'help-tip-button help-tip-tag' : 'help-tip-button'}
        aria-label={`${label}の説明`}
        aria-expanded={open}
        aria-controls={id}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {tag ?? <Icon name="help" size={16} />}
      </button>
      {open && (
        <span id={id} className="help-tip-text" role="note">
          {text}
        </span>
      )}
    </span>
  );
}
