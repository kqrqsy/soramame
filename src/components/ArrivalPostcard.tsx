import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { capitalLabel, countryOfCapital } from '../data/world';
import type { PendingArrivalRow } from '../db/db';
import { characterArtUrl, useCharacterArt } from '../hooks/useCharacters';
import { postcardPose } from '../lib/character';
import { visibleFrame } from '../lib/equip';
import { flagEmoji } from '../lib/flag';
import { postcardWeatherAt } from '../lib/postcard';
import type { ArrivalSouvenir } from '../lib/souvenir';
import { PostcardArt } from './PostcardArt';
import { Postmark } from './Postmark';
import { SouvenirStamp } from './SouvenirStamp';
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
 * 作業中に首都に着いた瞬間に、B案の入国カードを数秒出す（SPEC §14.2・DESIGN.md §5.1）。
 * 上の赤い帯に国旗（端末の国旗の絵文字）と「○○に到着！」、その下に少し傾けたハガキと消印、
 * おみやげの切手とスタンプを出す（SPEC §14.1）。
 * 天気を取り終えてから数え始め、決めた秒数がたつと自動で閉じる（閉じるボタンでも閉じられる）。
 * 登録したキャラで着いたときは、帯に「到着ポーズ」の画像（なければ飛行中の画像）も出す（SPEC §9.3）。
 * ただし、ハガキが到着ポーズの絵のときは、同じ絵が2つ並ばないよう帯には出さない（SPEC §14.3・§14.4）。
 */
export function ArrivalPostcard({ arrival, souvenir, visit, remaining, onClose, onCloseAll }: Props) {
  const loading = arrival.status === 'loading';
  const weather = arrival.status === 'ok' && arrival.weather ? postcardWeatherAt(arrival.at, arrival.weather) : null;
  const character = useCharacterArt(arrival.characterId);
  // 帯の小さなポーズ：登録したキャラで、ハガキが到着ポーズの絵でないときだけ
  const showBandPose = character.id !== null && postcardPose(character.id, character.urls) === null;
  // ハガキの右下に差出人の印が出るときは、消印をハガキの右上に押す（重ならないように）
  const hasSender = visibleFrame(arrival.frameId ?? null, character.id) !== null;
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
      <div className="entry-card theme-paper">
        <div className="entry-card-band">
          {showBandPose && (
            <img draggable={false} className="arrival-pose" src={characterArtUrl(character, 'arrival')} alt={`${character.name}の到着ポーズ`} />
          )}
          {flag && (
            <span className="arrival-flag" role="img" aria-label={`${country!.nameJa}の国旗`}>
              {flag}
            </span>
          )}
          <p className="arrival-title">{capitalLabel(arrival.capitalId)}に到着！</p>
        </div>

        <div className="entry-card-body">
          <div className={hasSender ? 'entry-card-postcard has-sender' : 'entry-card-postcard'}>
            <PostcardArt
              className="arrival-card"
              capitalId={arrival.capitalId}
              at={arrival.at}
              weather={weather}
              loading={loading}
              characterId={arrival.characterId}
              frameId={arrival.frameId}
            />
            <Postmark
              capitalId={arrival.capitalId}
              at={arrival.at}
              utcOffsetSec={weather ? weather.utcOffsetSec : -new Date(arrival.at).getTimezoneOffset() * 60}
            />
          </div>

          {(souvenir || visit !== undefined) && (
            <div className="arrival-gifts">
              {souvenir && <SouvenirStamp souvenir={souvenir} />}
              {visit !== undefined && (
                <div className="arrival-stamp">
                  <StampMark capitalId={arrival.capitalId} at={arrival.at} size={44} />
                  <span className="arrival-stamp-text">
                    <span>スタンプ</span>
                    <span>{visit === 1 ? 'ゲット！' : `${visit}回目`}</span>
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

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
    </div>
  );
}
