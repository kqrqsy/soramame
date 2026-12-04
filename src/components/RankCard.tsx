import { formatDuration } from '../lib/format';
import { rankLabel, weekRankStatus, type RankId } from '../lib/rank';

interface Props {
  rank: RankId;
  /** その週の作業時間（ミリ秒） */
  weekMs: number;
  /** どの週か（例：今週・先週・この週） */
  caption: string;
  /** 「次の段位まで あと○時間」を出すか（終わった週では出さない） */
  showNext: boolean;
}

/**
 * 週の段位の会員カード（DESIGN.md §5.4。B案）：「そらまめ航空 会員」・段位の名前・週の作業時間・次の段位まで。
 * カードの色は段位の色（rank-○○）。段位の名前は文字でも出すので、色だけで区別しない
 */
export function RankCard({ rank, weekMs, caption, showNext }: Props) {
  const next = weekRankStatus(weekMs).next;
  return (
    <div className={`rank-card rank-${rank}`}>
      <div className="rank-card-top">
        <span className="rank-card-airline">そらまめ航空 会員</span>
        <span className="rank-card-caption">{caption}</span>
      </div>
      <div className="rank-card-name display">{rankLabel(rank)}</div>
      <div className="rank-card-row">
        <span>週の作業時間</span>
        <span className="rank-card-hours display">{formatDuration(weekMs)}</span>
      </div>
      {showNext && (
        <div className="rank-card-next">
          {next ? `次の段位（${next.label}）まで あと${next.hours}時間` : 'いちばん上の段位です'}
        </div>
      )}
    </div>
  );
}
