import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { getTextScale } from '../db/settings';
import { rootFontSize, type TextScale } from '../lib/textScale';

/** 設定「文字の大きさ」（DESIGN.md §11.3）。読み込み中は undefined */
export function useTextScale(): TextScale | undefined {
  return useLiveQuery(() => getTextScale(), []);
}

/** 設定「文字の大きさ」を、画面全体（html の文字の大きさ）に当てる */
export function useApplyTextScale(): void {
  const scale = useTextScale();
  useEffect(() => {
    if (scale) document.documentElement.style.fontSize = rootFontSize(scale);
  }, [scale]);
}
