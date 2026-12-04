import { rankLabel, type RankId } from '../lib/rank';

/** 週間段位の札（色と名前。色だけで区別しないよう、名前も必ず出す。SPEC §16.1） */
export function RankBadge({ rank, size = 'normal' }: { rank: RankId; size?: 'normal' | 'large' }) {
  return <span className={`rank-badge rank-${rank}${size === 'large' ? ' is-large' : ''}`}>{rankLabel(rank)}</span>;
}
