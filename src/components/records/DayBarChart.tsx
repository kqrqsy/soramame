import { useState } from 'react';
import { formatDayLabel, formatDuration } from '../../lib/format';

const HOUR_MS = 60 * 60 * 1000;

/** グラフの大きさ（SVG の座標）と余白 */
const W = 320;
const H = 164;
/** 上の余白には、目盛りの単位（時間）を出す */
const PAD = { left: 26, right: 4, top: 22, bottom: 20 };
/** 棒の太さの上限（太くしすぎず、すき間を空ける） */
const MAX_BAR = 24;
/** 棒の先の角の丸み */
const RADIUS = 4;

export interface DayBar {
  /** 日のキー */
  dayKey: string;
  /** 下の目盛りに出す文字。空なら出さない（多いときは一部だけ出す） */
  tick: string;
  ms: number;
}

/** 目盛りの上限（時間）。いちばん長い日が入る、きりのよい数にする */
function niceMaxHours(maxMs: number): number {
  const hours = maxMs / HOUR_MS;
  for (const step of [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24]) {
    if (hours <= step) return step;
  }
  return Math.ceil(hours / 4) * 4;
}

/** 先だけ角を丸めた棒の形（下は四角のまま） */
function barPath(x: number, y: number, width: number, height: number): string {
  const r = Math.min(RADIUS, width / 2, height);
  const bottom = y + height;
  return [
    `M${x},${bottom}`,
    `V${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `H${x + width - r}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `V${bottom}`,
    'Z',
  ].join(' ');
}

/**
 * 日ごとの作業時間の縦棒グラフ（週・月の統計。SPEC §15）。
 * 1つの系列なので凡例は出さず、見出しで何のグラフかを示す。
 * 棒を押す（またはマウスをのせる）と、その日の時間を上に出す（もう一度押しても消さない。マウスでは、のせたときに
 * 選ばれるので、押して消えると困るため）。数字は「数字で見る」の表でも見られる。
 */
export function DayBarChart({ bars, todayKey, label }: { bars: DayBar[]; todayKey: string; label: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const maxHours = niceMaxHours(Math.max(...bars.map((b) => b.ms), 1));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / bars.length;
  const barW = Math.min(MAX_BAR, band * 0.62);
  const yOf = (ms: number) => PAD.top + plotH - (ms / (maxHours * HOUR_MS)) * plotH;
  const ticks = [0, maxHours / 2, maxHours];
  const current = bars.find((b) => b.dayKey === selected);

  return (
    <div className="day-chart">
      <p className="day-chart-readout" aria-live="polite">
        {current ? (
          <>
            <strong>{formatDuration(current.ms)}</strong>
            <span>{formatDayLabel(current.dayKey)}</span>
          </>
        ) : (
          <span className="card-note">棒を押すと、その日の時間が出ます</span>
        )}
      </p>
      <svg className="day-chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="day-chart-grid" x1={PAD.left} x2={W - PAD.right} y1={yOf(t * HOUR_MS)} y2={yOf(t * HOUR_MS)} />
            <text className="day-chart-axis" x={PAD.left - 4} y={yOf(t * HOUR_MS) + 3} textAnchor="end">
              {Number.isInteger(t) ? t : t.toFixed(1)}
            </text>
          </g>
        ))}
        <text className="day-chart-axis" x={2} y={4} textAnchor="start" dominantBaseline="hanging">
          時間
        </text>
        {bars.map((bar, i) => {
          const x = PAD.left + band * i + (band - barW) / 2;
          const y = yOf(bar.ms);
          const height = PAD.top + plotH - y;
          const isSelected = bar.dayKey === selected;
          return (
            <g key={bar.dayKey}>
              {height > 0.5 && (
                <path
                  className={`day-chart-bar${isSelected ? ' is-selected' : ''}${bar.dayKey === todayKey ? ' is-today' : ''}`}
                  d={barPath(x, y, barW, height)}
                />
              )}
              {bar.tick && (
                <text
                  className={bar.dayKey === todayKey ? 'day-chart-tick is-today' : 'day-chart-tick'}
                  x={PAD.left + band * i + band / 2}
                  y={H - 5}
                  textAnchor="middle"
                >
                  {bar.tick}
                </text>
              )}
              {/* 押せる範囲は棒より広く（帯の高さいっぱい）する */}
              <rect
                className="day-chart-hit"
                x={PAD.left + band * i}
                y={PAD.top}
                width={band}
                height={plotH + PAD.bottom}
                tabIndex={0}
                role="button"
                aria-label={`${formatDayLabel(bar.dayKey)} ${formatDuration(bar.ms)}`}
                onClick={() => setSelected(bar.dayKey)}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setSelected(bar.dayKey);
                }}
                onFocus={() => setSelected(bar.dayKey)}
              />
            </g>
          );
        })}
        <line className="day-chart-baseline" x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} />
      </svg>
      <details className="day-chart-table">
        <summary>数字で見る</summary>
        <table>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.dayKey}>
                <th scope="row">{formatDayLabel(bar.dayKey)}</th>
                <td>{formatDuration(bar.ms)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
