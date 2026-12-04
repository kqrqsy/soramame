import { capitalName } from '../data/world';
import { formatDayDate } from '../lib/format';
import { stampLines } from '../lib/stamps';

/** スタンプのインクの色（首都ごとに、IDから決める）。赤・紺・緑・紫の4色（DESIGN.md §5.3。色は styles/tokens.css） */
const INKS = ['var(--stamp-red)', 'var(--stamp-navy)', 'var(--stamp-green)', 'var(--stamp-purple)'];

/** 首都のIDから、毎回同じ数を作る（色と傾きを、首都ごとに変えるため） */
function hashOf(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * パスポート風のスタンプ（SPEC §11 スタンプ帳）。首都名と、初めて着いた日を押す。
 * at を渡さないときは、まだ押していない空の枠（点線）を描く。
 */
export function StampMark({ capitalId, at, size = 76 }: { capitalId: string; at?: number; size?: number }) {
  const name = capitalName(capitalId);
  const lines = stampLines(name);
  const longest = Math.max(...lines.map((l) => l.length));
  // 文字が多いほど小さくして、輪の内側（幅およそ52）に収める
  const fontSize = Math.min(13, 52 / Math.max(longest, 1));
  const lineGap = fontSize * 1.15;
  const firstY = 40 - ((lines.length - 1) * lineGap) / 2 + fontSize * 0.35 - (at !== undefined ? 3 : 0);

  if (at === undefined) {
    return (
      <svg className="stamp-mark is-empty" width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={`${name}（まだ）`}>
        <circle cx="40" cy="40" r="35" fill="none" style={{ stroke: 'var(--stamp-empty)' }} strokeWidth="2" strokeDasharray="5 4" />
        {lines.map((line, i) => (
          <text
            key={i}
            x="40"
            y={firstY + i * lineGap}
            textAnchor="middle"
            fontSize={fontSize}
            style={{ fill: 'var(--stamp-empty)' }}
            fontWeight="700"
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  const hash = hashOf(capitalId);
  const ink = INKS[hash % INKS.length]!;
  const tilt = (hash % 25) - 12;
  return (
    <svg className="stamp-mark" width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={`${name}のスタンプ`}>
      {/* 色は CSS の変数なので、属性ではなく style で塗る */}
      <g transform={`rotate(${tilt} 40 40)`} fill="none" style={{ stroke: ink, color: ink }} opacity="0.9">
        <circle cx="40" cy="40" r="35" strokeWidth="3" />
        <circle cx="40" cy="40" r="29.5" strokeWidth="1.2" />
        {lines.map((line, i) => (
          <text
            key={i}
            x="40"
            y={firstY + i * lineGap}
            textAnchor="middle"
            fontSize={fontSize}
            fontWeight="800"
            style={{ fill: ink }}
            stroke="none"
          >
            {line}
          </text>
        ))}
        <text x="40" y="58" textAnchor="middle" fontSize="7.5" fontWeight="700" style={{ fill: ink }} stroke="none">
          {formatDayDate(at)}
        </text>
        <text x="40" y="20" textAnchor="middle" fontSize="6.5" fontWeight="700" style={{ fill: ink }} stroke="none" letterSpacing="1">
          そらまめ便
        </text>
      </g>
    </svg>
  );
}
