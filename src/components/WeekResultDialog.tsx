import { formatDuration, formatWeekRange } from '../lib/format';
import { rankIndex, rankLabel, type WeekResult } from '../lib/rank';
import { RankBadge } from './RankBadge';

interface Props {
  result: WeekResult;
  onClose: () => void;
}

/** 前の週との差の書き方（例：＋2時間10分、−30分、同じ） */
function diffLabel(ms: number, previousMs: number): string {
  const diff = ms - previousMs;
  if (Math.abs(diff) < 60 * 1000) return '前の週と同じ';
  return `前の週より ${diff > 0 ? '＋' : '−'}${formatDuration(Math.abs(diff))}`;
}

/**
 * 月曜朝のリザルト（SPEC §16.2）：月曜4:00をすぎて初めて開いたとき、先週の段位を発表する。
 * 前の週との比べと、それまでの自己ベストとの比べも出す。
 */
export function WeekResultDialog({ result, onClose }: Props) {
  const up = rankIndex(result.rank) - rankIndex(result.previous.rank);
  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog week-result" role="alertdialog" aria-modal="true" aria-labelledby="week-result-title">
        <h2 id="week-result-title" className="dialog-title">
          先週のリザルト
        </h2>
        <p className="week-result-range">{formatWeekRange(result.weekKey)}</p>

        <div className="week-result-rank">
          <RankBadge rank={result.rank} size="large" />
          <p className="week-result-total">{formatDuration(result.ms)}</p>
        </div>

        <div className="result-travel week-result-compare">
          <p>{diffLabel(result.ms, result.previous.ms)}</p>
          {up !== 0 && (
            <p className={up > 0 ? 'week-result-up' : 'week-result-down'}>
              {rankLabel(result.previous.rank)} → {rankLabel(result.rank)}
              {up > 0 ? '　ランクアップ！' : ''}
            </p>
          )}
          {result.isNewBest && result.bestBefore && (
            <p className="week-result-best">自己ベスト更新！（これまで {formatDuration(result.bestBefore.ms)}）</p>
          )}
          {!result.isNewBest && result.bestBefore && (
            <p className="card-note">
              自己ベスト {formatDuration(result.bestBefore.ms)}（{formatWeekRange(result.bestBefore.key)}）
            </p>
          )}
        </div>

        <button type="button" className="btn btn-primary btn-block" onClick={onClose} autoFocus>
          OK
        </button>
      </div>
    </div>
  );
}
