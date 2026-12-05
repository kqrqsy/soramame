/**
 * アイコン枠を SVG で描く（DESIGN-UPDATE-2 §4.2）。
 * 形・色・太さ・飾り・動きは src/data/frames.ts のデータから決める（画像ファイルは使わない）。
 * 座標は、キャラの丸（直径40）の真ん中を原点にした、地図と同じ大きさ。輪は半径20〜28、飾りは半径34まで。
 * 動く枠は、OSの「視差効果を減らす」がオンのときは止める。ハガキの中など、止めて描くこともできる（animate=false）。
 * 左右を反対にしない（西へ飛ぶときにキャラの絵を反対にしても、枠の模様・文字はそのまま）。
 */
import { useId, type ReactNode } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import type { Frame, FrameMotion, FrameOrnament, FrameStyle } from '../data/frames';
import { useReducedMotion } from '../hooks/useReducedMotion';

const { ringInner: R0, ornamentMax: R_MAX, minRotationSec } = GAME_CONFIG.frame;
const TAU = Math.PI * 2;
/** 枠の絵の大きさ（飾りを含めた直径）と、キャラの丸の直径の比 */
export const FRAME_SPAN_RATIO = R_MAX / R0;

const deg = (rad: number) => (rad * 180) / Math.PI;
const polar = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
const fmt = (n: number) => Math.round(n * 100) / 100;

/** 色の一覧から i 番目（足りなければくり返す） */
function pick(colors: ReadonlyArray<string> | undefined, i: number, fallback: string): string {
  if (!colors || colors.length === 0) return fallback;
  return colors[i % colors.length] ?? fallback;
}

/** 動く部分。動きを止めるときは、そのまま描く */
function Moving({ motion, animate, children }: { motion: FrameMotion | undefined; animate: boolean; children: ReactNode }) {
  if (!motion || !animate) return <g>{children}</g>;
  const dur = `${Math.max(minRotationSec, motion.periodSec)}s`;
  return (
    <g>
      {children}
      {motion.kind === 'rotate' ? (
        <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="360 0 0" dur={dur} repeatCount="indefinite" />
      ) : (
        <animateTransform
          attributeName="transform"
          type="scale"
          values="1;1.06;1"
          keyTimes="0;0.5;1"
          calcMode="spline"
          keySplines="0.4 0 0.6 1;0.4 0 0.6 1"
          dur={dur}
          repeatCount="indefinite"
        />
      )}
    </g>
  );
}

// ---------------- 輪 ----------------

function Ring({ style, tone }: { style: FrameStyle; tone: string | null }) {
  const w = style.width;
  const rc = R0 + w / 2;
  const ro = R0 + w;
  const c0 = tone ?? pick(style.colors, 0, '#ffffff');
  const c1 = tone ?? pick(style.colors, 1, c0);
  const C = TAU * rc;

  switch (style.ring) {
    case 'line':
      return <circle r={rc} fill="none" stroke={c0} strokeWidth={w} />;
    case 'double': {
      const line = Math.max(0.8, w * 0.28);
      return (
        <g fill="none" stroke={c0} strokeWidth={line}>
          <circle r={R0 + line / 2} />
          <circle r={ro - line / 2} />
        </g>
      );
    }
    case 'dashed':
      return <circle r={rc} fill="none" stroke={c0} strokeWidth={w} strokeDasharray="3 2" />;
    case 'dotted': {
      const n = 30;
      return (
        <g fill={c0}>
          {Array.from({ length: n }, (_, i) => {
            const [x, y] = polar(rc, (i / n) * TAU);
            return <circle key={i} cx={fmt(x)} cy={fmt(y)} r={w / 2} />;
          })}
        </g>
      );
    }
    case 'wood':
      return (
        <g fill="none">
          <circle r={rc} stroke={c0} strokeWidth={w} />
          <g stroke={c1} strokeWidth={0.5} strokeLinecap="round">
            <circle r={R0 + w * 0.28} strokeDasharray="7 3 2 4" />
            <circle r={R0 + w * 0.55} strokeDasharray="10 2 4 3" strokeDashoffset={5} />
            <circle r={R0 + w * 0.8} strokeDasharray="4 5 8 2" strokeDashoffset={2} />
          </g>
          <circle r={R0 + 0.3} stroke={c1} strokeWidth={0.6} />
          <circle r={ro - 0.3} stroke={c1} strokeWidth={0.6} />
        </g>
      );
    case 'twist': {
      // ねじれた縄：太い輪に、ななめの筋
      const n = 40;
      const d = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU;
        const [x1, y1] = polar(R0 + 0.4, a);
        const [x2, y2] = polar(ro - 0.4, a + 0.13);
        return `M${fmt(x1)} ${fmt(y1)}L${fmt(x2)} ${fmt(y2)}`;
      }).join('');
      return (
        <g fill="none">
          <circle r={rc} stroke={c0} strokeWidth={w} />
          <path d={d} stroke={c1} strokeWidth={0.8} strokeLinecap="round" />
        </g>
      );
    }
    case 'band':
      return (
        <g fill="none">
          <circle r={rc} stroke={c0} strokeWidth={w} />
          <circle r={R0 + 0.3} stroke={c1} strokeWidth={0.6} />
          <circle r={ro - 0.3} stroke={c1} strokeWidth={0.6} />
        </g>
      );
    case 'perforated': {
      // 切手：外側に、小さな丸の出っぱり（ギザギザ）
      const n = 28;
      return (
        <g>
          <circle r={rc} fill="none" stroke={c0} strokeWidth={w} />
          <g fill={c0}>
            {Array.from({ length: n }, (_, i) => {
              const [x, y] = polar(ro, (i / n) * TAU);
              return <circle key={i} cx={fmt(x)} cy={fmt(y)} r={1.5} />;
            })}
          </g>
          <circle r={R0 + 0.3} fill="none" stroke={c1} strokeWidth={0.6} />
          <circle r={ro - 1.6} fill="none" stroke={c1} strokeWidth={0.5} />
        </g>
      );
    }
    case 'stripes': {
      // 航空便：色のしま。colors を順にくり返す
      const segments = 28;
      const L = C / segments;
      const n = style.colors.length;
      return (
        <g fill="none" strokeWidth={w}>
          {style.colors.map((color, k) => (
            <circle
              key={k}
              r={rc}
              stroke={tone ?? color}
              strokeDasharray={`${fmt(L)} ${fmt(L * (n - 1))}`}
              strokeDashoffset={fmt(-k * L)}
            />
          ))}
        </g>
      );
    }
    case 'cloud': {
      // 雲：もこもこの丸を、輪にそって並べる
      const n = 14;
      const puffs = Array.from({ length: n }, (_, i) => {
        const [x, y] = polar(rc + (i % 2 === 0 ? 0.6 : -0.2), (i / n) * TAU);
        return { x: fmt(x), y: fmt(y), r: i % 2 === 0 ? w * 0.6 : w * 0.5 };
      });
      return (
        <g>
          <g fill={c1}>
            {puffs.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y + 0.7} r={p.r} />
            ))}
          </g>
          <g fill={c0}>
            {puffs.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={p.r} />
            ))}
          </g>
        </g>
      );
    }
    case 'window': {
      // 飛行機の窓：角の丸い四角。真ん中はキャラの丸が見えるようにくりぬく
      const ow = ro;
      const oh = Math.min(R_MAX - 1, ro + 3);
      const iw = R0 + 1;
      const ih = R0 + 3;
      const rr = (hw: number, hh: number, r: number) =>
        `M${-hw + r} ${-hh}H${hw - r}A${r} ${r} 0 0 1 ${hw} ${-hh + r}V${hh - r}A${r} ${r} 0 0 1 ${hw - r} ${hh}` +
        `H${-hw + r}A${r} ${r} 0 0 1 ${-hw} ${hh - r}V${-hh + r}A${r} ${r} 0 0 1 ${-hw + r} ${-hh}Z`;
      return (
        <g>
          <path d={rr(ow, oh, 17) + rr(iw, ih, 14)} fill={c0} fillRule="evenodd" />
          <path d={rr(iw, ih, 14)} fill="none" stroke={c1} strokeWidth={1.2} />
          <path d={rr(ow - 0.4, oh - 0.4, 16.6)} fill="none" stroke={c1} strokeWidth={0.6} />
        </g>
      );
    }
    case 'graticule': {
      // 経緯線：青い輪に、細い線の網目
      const n = 24;
      const d = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU;
        const [x1, y1] = polar(R0, a);
        const [x2, y2] = polar(ro, a);
        return `M${fmt(x1)} ${fmt(y1)}L${fmt(x2)} ${fmt(y2)}`;
      }).join('');
      return (
        <g fill="none">
          <circle r={rc} stroke={c0} strokeWidth={w} />
          <g stroke={c1} strokeWidth={0.45}>
            <circle r={R0 + w / 3} />
            <circle r={R0 + (w * 2) / 3} />
            <path d={d} />
          </g>
        </g>
      );
    }
    case 'rainbow': {
      // 虹色：輪を虹の色に分けて、ぐるりと2回くり返す
      const n = style.colors.length;
      const L = C / (n * 2);
      return (
        <g fill="none" strokeWidth={w}>
          {[0, 1].flatMap((cycle) =>
            style.colors.map((color, k) => (
              <circle
                key={`${cycle}-${k}`}
                r={rc}
                stroke={tone ?? color}
                strokeDasharray={`${fmt(L + 0.3)} ${fmt(C - L - 0.3)}`}
                strokeDashoffset={fmt(-(cycle * n + k) * L)}
              />
            )),
          )}
        </g>
      );
    }
  }
}

// ---------------- 飾り ----------------

/** 輪の上に並べる飾りの角度（右を0、時計回り）。3つなら右上・左下・下 などに散らす */
function spots(count: number, start = -Math.PI / 3): number[] {
  return Array.from({ length: count }, (_, i) => start + (i / count) * TAU);
}

function Flower({ x, y, petal, center, rotate }: { x: number; y: number; petal: string; center: string; rotate: number }) {
  return (
    <g transform={`translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(rotate)})`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <ellipse key={i} cx={0} cy={-2.4} rx={1.9} ry={2.6} fill={petal} transform={`rotate(${i * 72})`} />
      ))}
      <circle r={1.1} fill={center} />
    </g>
  );
}

function starPoints(r: number, points: number, inner: number): string {
  return Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 === 0 ? r : r * inner;
    const [x, y] = polar(radius, (i / (points * 2)) * TAU - Math.PI / 2);
    return `${fmt(x)},${fmt(y)}`;
  }).join(' ');
}

function Ornament({ ornament, style, tone }: { ornament: FrameOrnament; style: FrameStyle; tone: string | null }) {
  const w = style.width;
  const rc = R0 + w / 2;
  const ro = R0 + w;
  const colors = ornament.colors;
  const c = (i: number) => tone ?? pick(colors, i, pick(style.colors, 0, '#ffffff'));
  const white = tone ?? '#ffffff';
  const count = ornament.count ?? 3;

  switch (ornament.kind) {
    case 'stitch':
      return <circle r={rc} fill="none" stroke={c(0)} strokeWidth={0.7} strokeDasharray="1.6 1.4" />;
    case 'cancelLines':
      // 消印の波線：輪の右に3本
      return (
        <g fill="none" stroke={c(0)} strokeWidth={1} strokeLinecap="round">
          {[-5, 0, 5].map((y) => (
            <path key={y} d={`M${R0 + 1} ${y}q1.6 -1.8 3.2 0t3.2 0t3.2 0t3.2 0`} />
          ))}
        </g>
      );
    case 'sakura':
      return (
        <g>
          {spots(count).map((a, i) => {
            const [x, y] = polar(rc, a);
            return <Flower key={i} x={x} y={y} petal={c(0)} center={c(1)} rotate={i * 25} />;
          })}
        </g>
      );
    case 'morningGlory': {
      // 朝顔：輪にそったつると、花
      const vine = Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * TAU;
        const [x, y] = polar(rc + Math.sin(a * 9) * 1.6, a);
        return `${i === 0 ? 'M' : 'L'}${fmt(x)} ${fmt(y)}`;
      }).join('');
      return (
        <g>
          <path d={`${vine}Z`} fill="none" stroke={c(2)} strokeWidth={0.8} />
          {spots(count, -Math.PI / 4).map((a, i) => {
            const [x, y] = polar(rc + 1, a);
            const [lx, ly] = polar(rc + 1, a + 0.45);
            return (
              <g key={i}>
                <ellipse cx={fmt(lx)} cy={fmt(ly)} rx={2.4} ry={1.4} fill={c(2)} transform={`rotate(${fmt(deg(a))} ${fmt(lx)} ${fmt(ly)})`} />
                <circle cx={fmt(x)} cy={fmt(y)} r={4} fill={c(i % 2)} />
                <g stroke={white} strokeOpacity={0.8} strokeWidth={0.5}>
                  {[0, 1, 2, 3, 4].map((k) => {
                    const [sx, sy] = polar(3.6, (k / 5) * TAU);
                    return <line key={k} x1={fmt(x)} y1={fmt(y)} x2={fmt(x + sx)} y2={fmt(y + sy)} />;
                  })}
                </g>
                <circle cx={fmt(x)} cy={fmt(y)} r={1.1} fill={white} />
              </g>
            );
          })}
        </g>
      );
    }
    case 'maple':
      return (
        <g>
          {spots(count).map((a, i) => {
            const [x, y] = polar(rc, a);
            return (
              <polygon
                key={i}
                points={starPoints(4.6, 5, 0.48)}
                fill={c(i)}
                transform={`translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(deg(a) + 90)})`}
              />
            );
          })}
        </g>
      );
    case 'snowflake':
      return (
        <g>
          {spots(count).map((a, i) => {
            const [x, y] = polar(rc, a);
            return (
              <g key={i} transform={`translate(${fmt(x)} ${fmt(y)}) rotate(${i * 20})`} stroke={c(0)} strokeWidth={0.9} strokeLinecap="round">
                {[0, 60, 120].map((r) => (
                  <g key={r} transform={`rotate(${r})`}>
                    <line x1={0} y1={-4.2} x2={0} y2={4.2} />
                    <line x1={0} y1={-2.6} x2={-1.2} y2={-3.6} />
                    <line x1={0} y1={-2.6} x2={1.2} y2={-3.6} />
                    <line x1={0} y1={2.6} x2={-1.2} y2={3.6} />
                    <line x1={0} y1={2.6} x2={1.2} y2={3.6} />
                  </g>
                ))}
                <circle r={0.9} fill={c(1)} stroke="none" />
              </g>
            );
          })}
        </g>
      );
    case 'compass': {
      // 方位磁石：外側の目盛りと N・E・S・W（文字は回さない・反対にしない）
      const ticks = Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * TAU;
        const long = i % 9 === 0;
        const [x1, y1] = polar(ro + 0.6, a);
        const [x2, y2] = polar(ro + (long ? 3.2 : 2), a);
        return `M${fmt(x1)} ${fmt(y1)}L${fmt(x2)} ${fmt(y2)}`;
      }).join('');
      const letters: Array<[string, number, number]> = [
        ['N', 0, -1],
        ['E', 1, 0],
        ['S', 0, 1],
        ['W', -1, 0],
      ];
      const radius = R_MAX - 3.6;
      return (
        <g>
          <path d={ticks} stroke={c(0)} strokeWidth={0.7} />
          {letters.map(([letter, dx, dy]) => (
            <text
              key={letter}
              x={dx * radius}
              y={dy * radius}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={5.6}
              fontWeight={700}
              fill={letter === 'N' ? c(1) : c(0)}
              stroke={c(2)}
              strokeWidth={1.1}
              paintOrder="stroke"
              fontFamily="system-ui, sans-serif"
            >
              {letter}
            </text>
          ))}
        </g>
      );
    }
    case 'clockTicks': {
      const d = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * TAU;
        const long = i % 3 === 0;
        const [x1, y1] = polar(R0 + w * (long ? 0.2 : 0.35), a);
        const [x2, y2] = polar(R0 + w * 0.8, a);
        return `M${fmt(x1)} ${fmt(y1)}L${fmt(x2)} ${fmt(y2)}`;
      }).join('');
      return <path d={d} stroke={c(0)} strokeWidth={0.9} strokeLinecap="round" />;
    }
    case 'clockHand':
      // 時計の針：真ん中から輪の外まで届く、細い針（真ん中はキャラにかからないよう、輪の中だけ描く）
      return (
        <g>
          <polygon points={`-0.9,${-R0 + 2} 0.9,${-R0 + 2} 0,${-ro - 1.5}`} fill={c(1)} />
          <circle cy={-R0 + 2} r={1.3} fill={c(0)} />
        </g>
      );
    case 'stars':
      return (
        <g>
          {spots(count, -Math.PI / 2).map((a, i) => {
            const [x, y] = polar(ro + 3, a);
            return (
              <polygon key={i} points={starPoints(3.2, 5, 0.45)} fill={c(i)} transform={`translate(${fmt(x)} ${fmt(y)}) rotate(${i * 15})`} />
            );
          })}
        </g>
      );
    case 'wings': {
      // 黄金の翼：輪の左右に、羽根の重なった翼
      const feathers = [0, 1, 2, 3].map((i) => {
        const tipX = R_MAX - i * 2.4;
        const tipY = -9 + i * 4.2;
        return `M${R0 + 2} ${-3 + i * 1.6}Q${tipX - 4} ${tipY - 3} ${tipX} ${tipY}Q${tipX - 3} ${tipY + 3.2} ${R0 + 2.5} ${0.5 + i * 1.6}Z`;
      });
      const wing = (
        <g>
          {feathers.map((d, i) => (
            <path key={i} d={d} fill={c(i === 0 ? 2 : 0)} stroke={c(1)} strokeWidth={0.6} strokeLinejoin="round" />
          ))}
        </g>
      );
      return (
        <g>
          {wing}
          <g transform="scale(-1 1)">{wing}</g>
        </g>
      );
    }
    case 'rays': {
      // 太陽のコロナ：外へ広がる光のとげ
      const n = count;
      return (
        <g>
          {Array.from({ length: n }, (_, i) => {
            const a = (i / n) * TAU;
            const long = i % 2 === 0;
            const [x1, y1] = polar(ro - 0.5, a - 0.11);
            const [x2, y2] = polar(ro - 0.5, a + 0.11);
            const [tx, ty] = polar(long ? R_MAX - 2.5 : R_MAX - 6, a);
            return <polygon key={i} points={`${fmt(x1)},${fmt(y1)} ${fmt(tx)},${fmt(ty)} ${fmt(x2)},${fmt(y2)}`} fill={c(i)} />;
          })}
        </g>
      );
    }
    case 'shide':
      // 紙垂：ジグザグの白い紙を、外へ向けて下げる
      return (
        <g>
          {spots(count, Math.PI / 4).map((a, i) => (
            <g key={i} transform={`rotate(${fmt(deg(a))}) translate(${fmt(ro - 1)} 0)`} strokeLinejoin="miter" fill="none">
              <path d="M0 -1.2L3 -1.2L1.6 1.4L5 1.4L3.6 4L7.4 4" stroke={c(1)} strokeWidth={2.4} />
              <path d="M0 -1.2L3 -1.2L1.6 1.4L5 1.4L3.6 4L7.4 4" stroke={c(0)} strokeWidth={1.6} />
            </g>
          ))}
        </g>
      );
    case 'ofuda':
      // お札：輪のまわりに、細長い紙（文字は書かない）
      return (
        <g>
          {spots(count, -Math.PI / 2).map((a, i) => (
            <g key={i} transform={`rotate(${fmt(deg(a) + 90)}) translate(0 ${-(R_MAX - 5)})`}>
              <rect x={-2.4} y={-4.6} width={4.8} height={9.2} rx={0.4} fill={c(0)} stroke={c(1)} strokeWidth={0.5} />
              <rect x={-1.6} y={-3.8} width={3.2} height={7.6} fill="none" stroke={c(1)} strokeWidth={0.4} />
              <circle r={1} fill={c(1)} />
            </g>
          ))}
        </g>
      );
    case 'yinYang': {
      // 小さな陰陽玉：輪の上に、向かい合わせに
      const r = 3.4;
      return (
        <g>
          {spots(count, 0).map((a, i) => {
            const [x, y] = polar(rc, a);
            return (
              <g key={i} transform={`translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(deg(a))})`}>
                <circle r={r} fill={c(1)} stroke={tone ?? '#5a1414'} strokeOpacity={0.6} strokeWidth={0.4} />
                <path d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${r / 2} ${r / 2} 0 0 1 0 0A${r / 2} ${r / 2} 0 0 0 0 ${-r}Z`} fill={c(0)} />
                <circle cy={-r / 2} r={r * 0.16} fill={c(0)} />
                <circle cy={r / 2} r={r * 0.16} fill={c(1)} />
              </g>
            );
          })}
        </g>
      );
    }
    case 'bullets':
      // 弾幕の輪：小さな弾（白い芯と色のふち）がめぐる
      return (
        <g>
          {spots(count, 0).map((a, i) => {
            const [x, y] = polar(ro + 3.4, a);
            return (
              <ellipse
                key={i}
                cx={fmt(x)}
                cy={fmt(y)}
                rx={1.5}
                ry={2.5}
                fill={white}
                stroke={c(i)}
                strokeWidth={1}
                transform={`rotate(${fmt(deg(a) + 90)} ${fmt(x)} ${fmt(y)})`}
              />
            );
          })}
        </g>
      );
  }
}

/**
 * 枠の絵（SVG の <g>）。原点がキャラの丸の真ん中、キャラの丸の半径が20の座標で描く。
 * 大きさを変えるときは、外側で scale する。tone を付けると、全部その1色で描く（図鑑のシルエット）
 */
export function FrameShape({ frame, animate = true, tone = null }: { frame: Frame; animate?: boolean; tone?: string | null }) {
  const reduced = useReducedMotion();
  const moving = animate && !reduced;
  const style = frame.style;
  return (
    <g className="frame-shape" aria-hidden="true">
      <Moving motion={style.ringMotion} animate={moving}>
        <Ring style={style} tone={tone} />
      </Moving>
      {(style.ornaments ?? []).map((ornament, i) => (
        <Moving key={i} motion={ornament.motion} animate={moving}>
          <Ornament ornament={ornament} style={style} tone={tone} />
        </Moving>
      ))}
    </g>
  );
}

/**
 * 丸いアイコンと枠を1つの絵にしたもの（ガチャ・図鑑・ホームなどで使う）。
 * imageUrl がなければ、灰色の丸に枠を付けて見せる。frame が null なら丸だけ。
 * 絵の大きさは className（CSS）で決める（飾りの分だけ、丸より大きい）
 */
export function FrameBadge({
  frame,
  imageUrl,
  animate = true,
  silhouette = false,
  className,
}: {
  frame: Frame | null;
  imageUrl?: string | null;
  animate?: boolean;
  /** 持っていない枠を、灰色のシルエットで見せる（図鑑） */
  silhouette?: boolean;
  className?: string;
}) {
  const clipId = `frame-badge-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      className={['frame-badge', silhouette ? 'is-silhouette' : '', className ?? ''].filter(Boolean).join(' ')}
      viewBox={`${-R_MAX} ${-R_MAX} ${R_MAX * 2} ${R_MAX * 2}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <circle r={R0} />
        </clipPath>
      </defs>
      {imageUrl ? (
        <image
          href={imageUrl}
          x={-R0}
          y={-R0}
          width={R0 * 2}
          height={R0 * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`}
        />
      ) : (
        <circle className="frame-badge-placeholder" r={R0} />
      )}
      {frame && <FrameShape frame={frame} animate={animate && !silhouette} tone={silhouette ? 'currentColor' : null} />}
    </svg>
  );
}

/**
 * HTML の丸いアイコン（img など）の上に重ねる枠。親の要素を position: relative にして、その中に置く。
 * 親の大きさ＝キャラの丸の大きさとして、飾りの分だけはみ出して描く
 */
export function FrameOverlay({ frame, animate = true }: { frame: Frame; animate?: boolean }) {
  const span = `${FRAME_SPAN_RATIO * 100}%`;
  return (
    <svg className="frame-overlay" viewBox={`${-R_MAX} ${-R_MAX} ${R_MAX * 2} ${R_MAX * 2}`} style={{ width: span, height: span }} aria-hidden="true">
      <FrameShape frame={frame} animate={animate} />
    </svg>
  );
}
