import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { capitalName } from '../data/world';
import type { PendingArrivalRow } from '../db/db';
import { postcardWeatherAt } from '../lib/postcard';
import { PostcardArt } from './PostcardArt';

interface Props {
  arrival: PendingArrivalRow;
  /** まだ出していないハガキの数（これも含む） */
  remaining: number;
  onClose: () => void;
  onCloseAll: () => void;
}

/**
 * 作業中に首都に着いた瞬間に、地図の上にハガキを数秒出す（SPEC §14.2）。
 * 天気を取り終えてから数え始め、決めた秒数がたつと自動で閉じる（閉じるボタンでも閉じられる）。
 * 国旗・おみやげを含む本番の到着演出（SPEC §14.1）は、のちのフェーズで作る。
 */
export function ArrivalPostcard({ arrival, remaining, onClose, onCloseAll }: Props) {
  const loading = arrival.status === 'loading';
  const weather = arrival.status === 'ok' && arrival.weather ? postcardWeatherAt(arrival.at, arrival.weather) : null;

  // 閉じる処理は描き直しのたびに作り直されるので、タイマーからは ref で最新のものを呼ぶ
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => closeRef.current(), GAME_CONFIG.postcard.showSec * 1000);
    return () => window.clearTimeout(timer);
  }, [arrival.key, loading]);

  return (
    <div className="arrival-overlay" role="status" aria-live="polite">
      <p className="arrival-title">{capitalName(arrival.capitalId)}に到着！</p>
      <PostcardArt className="arrival-card" capitalId={arrival.capitalId} at={arrival.at} weather={weather} loading={loading} />
      <div className="arrival-actions">
        {remaining > 1 && (
          <button type="button" className="btn btn-text" onClick={onCloseAll}>
            すべて閉じる（あと{remaining - 1}枚）
          </button>
        )}
        <button type="button" className="btn btn-secondary arrival-close" onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}
