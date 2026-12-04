import type { SouvenirStar } from '../lib/souvenir';

/** ★ごとの包み紙の色 */
const WRAP_COLORS: Record<SouvenirStar, { box: string; ribbon: string }> = {
  1: { box: '#7cc46a', ribbon: '#f7f3d6' },
  2: { box: '#5aa6dc', ribbon: '#fff1a8' },
  3: { box: '#f0b63a', ribbon: '#d8457a' },
};

/**
 * おみやげの絵（リボンをかけた包み。品物そのものは描かない）
 * - owned：持っている（★の色）
 * - silhouette：まだ持っていない（灰色のシルエット。SPEC §11）
 * - notReady：準備中（点線の箱と「？」）
 */
export function SouvenirIcon({
  star,
  state = 'owned',
  size = 48,
}: {
  star: SouvenirStar;
  state?: 'owned' | 'silhouette' | 'notReady';
  size?: number;
}) {
  if (state === 'notReady') {
    return (
      <svg className="souvenir-icon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="9" y="17" width="30" height="24" rx="4" fill="none" stroke="#b5c1ca" strokeWidth="2" strokeDasharray="4 3" />
        <text x="24" y="35" textAnchor="middle" fontSize="15" fontWeight="700" fill="#9aa7b1">
          ？
        </text>
      </svg>
    );
  }
  const colors = state === 'silhouette' ? { box: '#cdd6dd', ribbon: '#cdd6dd' } : WRAP_COLORS[star];
  return (
    <svg className="souvenir-icon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      {/* リボンの結び目 */}
      <path d="M24 15c-3-7-11-8-11-3s7 4 11 3Zm0 0c3-7 11-8 11-3s-7 4-11 3Z" fill={colors.ribbon} stroke={colors.box} strokeWidth="1.5" />
      {/* ふた */}
      <rect x="7" y="15" width="34" height="8" rx="2" fill={colors.box} />
      {/* 箱 */}
      <rect x="9" y="22" width="30" height="19" rx="2" fill={colors.box} />
      {state === 'owned' && (
        <>
          <rect x="9" y="22" width="30" height="2.5" fill="rgb(0 0 0 / 0.12)" />
          <rect x="21.5" y="15" width="5" height="26" fill={colors.ribbon} />
        </>
      )}
    </svg>
  );
}

/** ★の数の表示（例：★★☆）。読み上げでは「★2」 */
export function SouvenirStars({ star }: { star: SouvenirStar }) {
  return (
    <span className={`souvenir-stars star-${star}`} aria-label={`★${star}`}>
      {'★'.repeat(star)}
      <span className="souvenir-stars-empty">{'☆'.repeat(3 - star)}</span>
    </span>
  );
}
