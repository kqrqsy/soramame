import type { CSSProperties } from 'react';
import cafeRestingUrl from '../assets/cafe-resting.svg';
import { GAME_CONFIG } from '../config/gameConfig';
import { useCurrentCharacter } from '../hooks/useCharacters';
import { restPhoto } from '../lib/character';
import { formatClock, formatTime } from '../lib/format';

interface Props {
  /** 休憩を始めてからの時間（ミリ秒） */
  restMs: number;
  /** いまの休憩を始めた時刻（消印に出す） */
  startedAt: number;
}

/**
 * 休憩中の画面：「ぼかした背景＋休憩ハガキ」（DESIGN.md §11.4）。
 * 登録したキャラの「休憩中」の画像があれば、それをハガキにして、後ろにも大きく広げてぼかして敷く。
 * 画像がないとき（仮キャラ・休憩中の画像のないキャラ）は、ハガキの中をカフェの絵にして、背景はラウンジの色のまま
 */
export function RestScene({ restMs, startedAt }: Props) {
  const character = useCurrentCharacter();
  const photo = restPhoto(character.id, character.urls);
  const { backdrop, postcard } = GAME_CONFIG.rest;
  const style = {
    '--rest-blur': `${backdrop.blurPx}px`,
    '--rest-brightness': backdrop.brightness,
    '--rest-saturate': backdrop.saturate,
    '--rest-backdrop-scale': backdrop.scale,
    '--rest-side': `${postcard.sideMarginPx}px`,
  } as CSSProperties;
  return (
    <div className={photo ? 'rest-scene has-photo' : 'rest-scene'} style={style}>
      {photo && <img draggable={false} className="rest-backdrop" src={photo} alt="" aria-hidden="true" />}
      <div className="rest-postcard-area">
        <RestPostcard
          src={photo ?? cafeRestingUrl}
          alt={photo ? `カフェでひと休みしている${character.name}` : 'カフェでひと休みしているキャラ'}
          restMs={restMs}
          startedAt={startedAt}
        />
      </div>
    </div>
  );
}

/**
 * 休憩のハガキ（横長3:2）。白いふち・少し傾ける・左上に消印・下に「カフェで休憩中」「休憩 0:00」の帯。
 * キャラの登録の画面の見本でも使う（restMs を渡さなければ、帯の時間は 00:00）
 */
export function RestPostcard({
  src,
  alt,
  restMs = 0,
  startedAt,
  className,
}: {
  src: string;
  alt: string;
  restMs?: number;
  startedAt?: number;
  className?: string;
}) {
  const { tiltDeg, borderPx } = GAME_CONFIG.rest.postcard;
  const style = { '--rest-tilt': `${tiltDeg}deg`, '--rest-border': `${borderPx}px` } as CSSProperties;
  return (
    <figure className={className ? `rest-postcard ${className}` : 'rest-postcard'} style={style}>
      <img draggable={false} className="rest-postcard-image" src={src} alt={alt} />
      <CafePostmark time={startedAt === undefined ? null : formatTime(startedAt)} />
      <figcaption className="rest-postcard-band">
        <span>カフェで休憩中</span>
        <span className="rest-time">休憩 {formatClock(restMs)}</span>
      </figcaption>
    </figure>
  );
}

/** 休憩のハガキの消印：赤い二重丸に「CAFE」と休憩を始めた時刻、右に波線（到着のハガキの消印と同じ作り） */
function CafePostmark({ time }: { time: string | null }) {
  return (
    <svg className="rest-postmark" viewBox="0 0 120 76" aria-hidden="true">
      <circle className="rest-postmark-base" cx={38} cy={38} r={25} />
      <g className="rest-postmark-ink">
        <circle cx={38} cy={38} r={25} strokeWidth={1.6} />
        <circle cx={38} cy={38} r={20} strokeWidth={0.8} />
        <path d="M66 30 q8 -5 16 0 t16 0 t16 0 M66 38 q8 -5 16 0 t16 0 t16 0 M66 46 q8 -5 16 0 t16 0 t16 0" strokeWidth={1.2} />
      </g>
      <g className="rest-postmark-text" textAnchor="middle">
        <text x={38} y={34} fontSize={9} fontWeight={700} letterSpacing={1}>
          CAFE
        </text>
        {time && (
          <text x={38} y={48} fontSize={11} fontWeight={700}>
            {time}
          </text>
        )}
      </g>
    </svg>
  );
}
