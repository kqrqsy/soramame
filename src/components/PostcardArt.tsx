import { useId } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import type { Frame } from '../data/frames';
import { capitalLabel } from '../data/world';
import { characterArtUrl, useCharacterArt } from '../hooks/useCharacters';
import { postcardPose } from '../lib/character';
import { visibleFrame } from '../lib/equip';
import { formatLocalDate, formatLocalTime } from '../lib/format';
import type { PostcardWeather } from '../lib/postcard';
import { WEATHER_LABELS, type SkyPhase, type WeatherCategory } from '../lib/weather';
import { FRAME_SPAN_RATIO, FrameShape } from './FrameArt';

/** ハガキの大きさ（座標の範囲。横3：縦2） */
const W = 300;
const H = 200;

/** 空の色（上から下へのグラデーション）。天気がわからないときは unknown */
const SKY_STOPS: Record<SkyPhase | 'unknown', ReadonlyArray<readonly [number, string]>> = {
  dawn: [
    [0, '#8fb3e0'],
    [0.55, '#f6c6c8'],
    [1, '#fde2bd'],
  ],
  day: [
    [0, '#5fb4e6'],
    [1, '#d3edfb'],
  ],
  dusk: [
    [0, '#55478a'],
    [0.5, '#e2849b'],
    [1, '#f8b47a'],
  ],
  night: [
    [0, '#0c1834'],
    [1, '#2b416f'],
  ],
  unknown: [
    [0, '#b4c9dc'],
    [1, '#e7eff5'],
  ],
};

/** 地面（手前の丘・奥の丘・町） */
const GROUND: Record<SkyPhase | 'unknown', { far: string; near: string; town: string }> = {
  dawn: { far: '#c9a3a0', near: '#a98584', town: '#8d6c70' },
  day: { far: '#a9d18f', near: '#86bd6e', town: '#6c9a5a' },
  dusk: { far: '#8e6b8c', near: '#6f5272', town: '#56405c' },
  night: { far: '#22355a', near: '#18284a', town: '#101d39' },
  unknown: { far: '#b9c6b3', near: '#9fb09a', town: '#86977f' },
};

/** 雪の日の地面 */
const SNOW_GROUND = { far: '#f1f5fa', near: '#dfe7f1', town: '#a9b6c8' };
const SNOW_GROUND_NIGHT = { far: '#8e9dbb', near: '#76869f', town: '#4a5874' };

/** 天気ごとに空をくもらせる濃さ */
const GLOOM: Record<WeatherCategory, number> = { clear: 0, cloudy: 0.12, fog: 0.3, rain: 0.25, snow: 0.12, thunder: 0.38 };

/** 夜空の星の位置 */
const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [118, 22, 1.2],
  [150, 46, 0.9],
  [176, 18, 1.4],
  [262, 96, 1],
  [96, 64, 0.8],
  [284, 30, 1.1],
  [200, 58, 0.8],
];

/** 町の建物（どこの国でもない、四角い建物と三角屋根の家） */
const TOWN: ReadonlyArray<readonly [number, number, number]> = [
  [182, 14, 20],
  [198, 11, 30],
  [211, 16, 24],
  [229, 10, 36],
  [241, 17, 22],
];

function Cloud({ x, y, scale, fill }: { x: number; y: number; scale: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={fill}>
      <ellipse cx={-16} cy={4} rx={16} ry={11} />
      <ellipse cx={2} cy={-4} rx={18} ry={14} />
      <ellipse cx={20} cy={4} rx={15} ry={10} />
      <rect x={-30} y={4} width={62} height={10} rx={5} />
    </g>
  );
}

function weatherText(weather: PostcardWeather | null, loading: boolean): string {
  if (loading) return '天気を取得中…';
  if (!weather) return '天気不明';
  const label = weather.weatherCat ? WEATHER_LABELS[weather.weatherCat] : '天気不明';
  return `${label} ${Math.round(weather.tempC)}℃`;
}

/** 端末の時刻の時差（秒）。現地の時差がわからないときに使う */
function deviceOffsetSec(at: number): number {
  return -new Date(at).getTimezoneOffset() * 60;
}

interface Props {
  capitalId: string;
  /** 着いた時刻 */
  at: number;
  /** ハガキに残した天気。わからなければ null（天気不明） */
  weather: PostcardWeather | null;
  /** 天気を取っている途中か */
  loading?: boolean;
  /** 着いたときに飛んでいたキャラ（ハガキに残した番号）。null・ない・削除したキャラは仮キャラで描く */
  characterId?: number | null;
  /** 着いたときに装備していた枠（差出人の印に描く。DESIGN-UPDATE-3 §4）。null・ないときは印を出さない */
  frameId?: string | null;
  className?: string;
}

/** 文字の帯の上の端 */
const BAND_TOP = 164;

/**
 * 差出人の印（DESIGN-UPDATE-3 §4.1）：ハガキの右下（文字の帯のすぐ上）に、キャラの丸いアイコンと、着いたときの枠を描く。
 * 直径は、枠の飾りを含めてハガキの横幅の18%くらい（gameConfig の postcard.senderMarkRatio）。
 * 丸の切り方は作業中の地図の丸と同じ。動く枠も、ハガキの中では止めて描く
 */
function SenderMark({ id, frame, iconUrl }: { id: string; frame: Frame; iconUrl: string }) {
  const outer = (W * GAME_CONFIG.postcard.senderMarkRatio) / 2;
  const r = outer / FRAME_SPAN_RATIO;
  const cx = W - 8 - outer;
  const cy = BAND_TOP - 4 - outer;
  return (
    <g className="postcard-sender" transform={`translate(${cx} ${cy})`}>
      <defs>
        <clipPath id={`${id}-sender`}>
          <circle r={r} />
        </clipPath>
      </defs>
      <circle r={r} style={{ fill: 'var(--paper-card)' }} />
      <image
        href={iconUrl}
        x={-r}
        y={-r}
        width={r * 2}
        height={r * 2}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${id}-sender)`}
      />
      <g transform={`scale(${r / GAME_CONFIG.frame.ringInner})`}>
        <FrameShape frame={frame} animate={false} />
      </g>
    </g>
  );
}

/**
 * 到着ポストカードの絵（SPEC §14.2）。保存した「首都・日時・天気・空の色・気温」から、そのつど描く。
 * - 登録したキャラで、到着ポーズの画像があるとき：風景は描かず、到着ポーズをハガキいっぱいに横長で出す（SPEC §14.4）
 * - それ以外（仮キャラ・到着ポーズのないキャラ）：空・天気・丘・町の風景に、「飛行中」の画像を小さく出す（SPEC §9.3）。
 *   仮キャラは「羽の生えたコーヒー豆」
 * どちらにも、左上の「そらまめ便」の消印と、下の文字の帯（首都名・現地の日時・天気・気温）を出す
 */
export function PostcardArt({ capitalId, at, weather, loading = false, characterId = null, frameId = null, className }: Props) {
  const id = useId().replace(/:/g, '');
  const character = useCharacterArt(characterId);
  // 差出人の印の枠（そらまめ・削除したキャラ・枠なし・古いハガキでは出さない）
  const senderFrame = visibleFrame(frameId, character.id);
  // 到着ポーズの絵にするとき、その画像のURL（風景のハガキにするときは null）
  const pose = postcardPose(character.id, character.urls);
  const phase: SkyPhase | 'unknown' = weather ? weather.skyPhase : 'unknown';
  const category = weather?.weatherCat ?? null;
  const night = phase === 'night';
  const offset = weather ? weather.utcOffsetSec : deviceOffsetSec(at);
  const date = formatLocalDate(at, offset);
  const time = `${formatLocalTime(at, offset)}${weather ? '（現地）' : ''}`;
  const label = capitalLabel(capitalId);
  const weatherLabel = weatherText(weather, loading);

  const showSun = phase !== 'night' && phase !== 'unknown' && (category === 'clear' || category === 'cloudy');
  const showMoon = night && (category === 'clear' || category === 'cloudy');
  const showStars = night && category === 'clear';
  const cloudy = category !== null && category !== 'clear';
  const darkCloud = category === 'rain' || category === 'thunder';
  const cloudFill = night ? (darkCloud ? '#4a5878' : '#7d8db0') : darkCloud ? '#a7b1bf' : '#ffffff';
  const sunPos = phase === 'dawn' ? { x: 66, y: 138, color: '#ffd58f' } : phase === 'dusk' ? { x: 236, y: 138, color: '#ffb57a' } : { x: 238, y: 50, color: '#fff2a8' };
  const ground = category === 'snow' ? (night ? SNOW_GROUND_NIGHT : SNOW_GROUND) : GROUND[phase];
  const markDate = date.replace(/^\d+年/, '').replace('月', '.').replace('日', '');

  return (
    <svg
      className={className ? `postcard-art ${className}` : 'postcard-art'}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${label}のポストカード：${date} ${time}、${weatherLabel}`}
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          {SKY_STOPS[phase].map(([offsetStop, color]) => (
            <stop key={offsetStop} offset={offsetStop} stopColor={color} />
          ))}
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={sunPos.color} stopOpacity="0.9" />
          <stop offset="1" stopColor={sunPos.color} stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}-moon`}>
          <rect width={W} height={H} fill="white" />
          <circle cx={246} cy={44} r={15} fill="black" />
        </mask>
        <clipPath id={`${id}-card`}>
          <rect width={W} height={H} rx={10} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${id}-card)`}>
        {pose ? (
          <>
            {/* 到着ポーズ（SPEC §14.4）：ハガキいっぱいに広げ、はみ出したところは切る（真ん中を残す）。透明なところは紙の色 */}
            <rect width={W} height={H} style={{ fill: 'var(--paper-card)' }} />
            <image href={pose} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" />
          </>
        ) : (
          <>
            <rect width={W} height={H} fill={`url(#${id}-sky)`} />

            {showStars &&
              STARS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fdf8dc" opacity={0.9} />)}
            {showSun && (
              <g>
                <circle cx={sunPos.x} cy={sunPos.y} r={40} fill={`url(#${id}-glow)`} />
                <circle cx={sunPos.x} cy={sunPos.y} r={19} fill={sunPos.color} />
              </g>
            )}
            {showMoon && <circle cx={238} cy={50} r={17} fill="#f6f0cf" mask={`url(#${id}-moon)`} />}

            {/* 天気でくもった空 */}
            {category && GLOOM[category] > 0 && (
              <rect width={W} height={H} fill={night ? '#0a1124' : '#7d8794'} opacity={GLOOM[category]} />
            )}

            {cloudy && (
              <g opacity={category === 'fog' ? 0.75 : 0.95}>
                <Cloud x={84} y={44} scale={1.15} fill={cloudFill} />
                <Cloud x={196} y={70} scale={0.95} fill={cloudFill} />
                {/* くもりの日は、太陽（月）に雲が少しかかる */}
                {category !== 'fog' && <Cloud x={254} y={64} scale={0.85} fill={cloudFill} />}
              </g>
            )}

            {/* 地面と町 */}
            <path d="M0 150 Q60 126 130 142 T300 134 V200 H0Z" fill={ground.far} />
            <g fill={ground.town}>
              {TOWN.map(([x, w, h]) => (
                <rect key={x} x={x} y={152 - h} width={w} height={h} />
              ))}
              <path d="M150 152 v-12 l8 -8 l8 8 v12Z M166 152 v-10 l7 -7 l7 7 v10Z" />
            </g>
            {night && (
              <g fill="#ffd97a" opacity={0.9}>
                <rect x={201} y={128} width={3} height={3} />
                <rect x={232} y={122} width={3} height={3} />
                <rect x={232} y={132} width={3} height={3} />
                <rect x={186} y={142} width={3} height={3} />
                <rect x={244} y={138} width={3} height={3} />
              </g>
            )}
            <path d="M0 162 Q80 146 160 158 T300 150 V200 H0Z" fill={ground.near} />

            {/* 雨・雪・霧・雷 */}
            {(category === 'rain' || category === 'thunder') && (
              <g stroke={night ? '#9fb6dc' : '#ffffff'} strokeWidth={1.4} strokeLinecap="round" opacity={0.75}>
                {Array.from({ length: 26 }, (_, i) => {
                  const x = 8 + ((i * 37) % 292);
                  const y = 52 + ((i * 53) % 110);
                  return <line key={i} x1={x} y1={y} x2={x - 3} y2={y + 10} />;
                })}
              </g>
            )}
            {category === 'snow' && (
              <g fill="#ffffff" opacity={0.95}>
                {Array.from({ length: 30 }, (_, i) => {
                  const x = 6 + ((i * 41) % 292);
                  const y = 40 + ((i * 29) % 124);
                  return <circle key={i} cx={x} cy={y} r={1.4 + (i % 3) * 0.6} />;
                })}
              </g>
            )}
            {category === 'fog' && (
              <g fill={night ? '#9aa8c4' : '#f4f7fa'} opacity={0.6}>
                <rect x={-20} y={96} width={220} height={12} rx={6} />
                <rect x={90} y={118} width={240} height={14} rx={7} />
                <rect x={-10} y={140} width={200} height={12} rx={6} />
              </g>
            )}
            {category === 'thunder' && <path d="M206 78 l-12 22 h10 l-8 20 l22 -28 h-11 l9 -14Z" fill="#ffe66b" />}

            {/* 着いたときに飛んでいたキャラ（仮キャラは羽の生えたコーヒー豆） */}
            <image href={characterArtUrl(character, 'flying')} x={112} y={66} width={56} height={56} />
          </>
        )}

        {/* 消印（どんな空の色の上でも読めるよう、うすい白の丸を敷く） */}
        <circle cx={40} cy={38} r={25} fill="#ffffff" opacity={0.6} />
        <g stroke="#c4554f" fill="none" opacity={0.8}>
          <circle cx={40} cy={38} r={25} strokeWidth={1.6} />
          <circle cx={40} cy={38} r={20} strokeWidth={0.8} />
          <path d="M68 30 q8 -5 16 0 t16 0 t16 0 M68 38 q8 -5 16 0 t16 0 t16 0 M68 46 q8 -5 16 0 t16 0 t16 0" strokeWidth={1.2} />
        </g>
        <g fill="#c4554f" opacity={0.85} textAnchor="middle">
          <text x={40} y={33} fontSize={8} fontWeight={700}>
            そらまめ便
          </text>
          <text x={40} y={47} fontSize={11} fontWeight={700}>
            {markDate}
          </text>
        </g>

        {/* 差出人の印（キャラのアイコン。なければ飛行中の画像） */}
        {senderFrame && <SenderMark id={id} frame={senderFrame} iconUrl={characterArtUrl(character, 'icon')} />}

        {/* 文字の帯 */}
        <rect x={0} y={BAND_TOP} width={W} height={H - BAND_TOP} fill="#ffffff" opacity={0.9} />
        <text x={12} y={180} fontSize={13} fontWeight={700} fill="#24323d">
          {label}
        </text>
        <text x={12} y={194} fontSize={10} fill="#4d5c68">
          {`${date} ${time}・${weatherLabel}`}
        </text>
      </g>
    </svg>
  );
}
