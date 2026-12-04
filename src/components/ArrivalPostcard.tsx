import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { capitalName, countryOfCapital } from '../data/world';
import type { PendingArrivalRow } from '../db/db';
import { characterArtUrl, useCharacterArt } from '../hooks/useCharacters';
import { flagEmoji } from '../lib/flag';
import { postcardWeatherAt } from '../lib/postcard';
import type { ArrivalSouvenir } from '../lib/souvenir';
import { PostcardArt } from './PostcardArt';
import { SouvenirLine } from './SouvenirLine';
import { StampMark } from './StampMark';

interface Props {
  arrival: PendingArrivalRow;
  /** その首都で引いたおみやげ。まだわからなければ undefined */
  souvenir?: ArrivalSouvenir;
  /** その首都への何回目の訪問か（スタンプ帳）。まだわからなければ undefined */
  visit?: number;
  /** まだ出していないハガキの数（これも含む） */
  remaining: number;
  onClose: () => void;
  onCloseAll: () => void;
}

/**
 * 作業中に首都に着いた瞬間に、地図の上にハガキを数秒出す（SPEC §14.2）。
 * 国旗（端末の国旗の絵文字）と「○○に到着！」を出し、ハガキの下に、引いたおみやげとスタンプを出す（SPEC §14.1）。
 * 天気を取り終えてから数え始め、決めた秒数がたつと自動で閉じる（閉じるボタンでも閉じられる）。
 * 登録したキャラで着いたときは、「到着ポーズ」の画像（なければ飛行中の画像）も出す（SPEC §9.3）。
 */
export function ArrivalPostcard({ arrival, souvenir, visit, remaining, onClose, onCloseAll }: Props) {
  const loading = arrival.status === 'loading';
  const weather = arrival.status === 'ok' && arrival.weather ? postcardWeatherAt(arrival.at, arrival.weather) : null;
  const character = useCharacterArt(arrival.characterId);
  const country = countryOfCapital(arrival.capitalId);
  const flag = country ? flagEmoji(country.code) : '';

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
      <div className="arrival-head">
        {character.id !== null && (
          <img className="arrival-pose" src={characterArtUrl(character, 'arrival')} alt={`${character.name}の到着ポーズ`} />
        )}
        {flag && (
          <span className="arrival-flag" role="img" aria-label={`${country!.nameJa}の国旗`}>
            {flag}
          </span>
        )}
        <p className="arrival-title">{capitalName(arrival.capitalId)}に到着！</p>
      </div>
      <PostcardArt
        className="arrival-card"
        capitalId={arrival.capitalId}
        at={arrival.at}
        weather={weather}
        loading={loading}
        characterId={arrival.characterId}
      />
      {(souvenir || visit !== undefined) && (
        <div className="arrival-gifts">
          {souvenir && <SouvenirLine souvenir={souvenir} className="arrival-gift" />}
          {visit !== undefined && (
            <div className="arrival-stamp">
              <StampMark capitalId={arrival.capitalId} at={arrival.at} size={40} />
              <span className="arrival-stamp-text">
                <span>スタンプ</span>
                <span>{visit === 1 ? 'ゲット！' : `${visit}回目`}</span>
              </span>
            </div>
          )}
        </div>
      )}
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
