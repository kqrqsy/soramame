import { GAME_CONFIG } from '../config/gameConfig';
import { capitalLabel } from '../data/world';
import { formatDuration, formatKm, formatTime, formatTimeJa } from '../lib/format';
import type { FinishResult } from '../store/timerStore';
import { SouvenirLine } from './SouvenirLine';

interface Props {
  result: FinishResult;
  onClose: () => void;
}

/** 豆の内わけ（例：「移動 24粒・到着 5粒・おみやげ 10粒」）。0粒のものは出さない（移動は必ず出す） */
function beansDetail(beans: FinishResult['beans']): string {
  const parts = [`移動 ${beans.distance}粒`];
  if (beans.arrival > 0) parts.push(`到着 ${beans.arrival}粒`);
  if (beans.souvenir > 0) parts.push(`おみやげ ${beans.souvenir}粒`);
  return `（${parts.join('・')}）`;
}

/** 着いた首都の、スタンプの一言 */
function visitLabel(visit: number | undefined): string | null {
  if (visit === undefined) return null;
  return visit === 1 ? 'スタンプ ゲット！' : `スタンプ ${visit}回目`;
}

/**
 * 作業を終えたときに出る結果のお知らせ。
 * 着いた首都ごとに、手に入れたおみやげとスタンプも出す（アプリを閉じている間に着いた首都の分も、ここで見られる。SPEC §14.1）
 */
export function ResultDialog({ result, onClose }: Props) {
  let title = 'おつかれさまでした';
  if (result.countdownCompleted) {
    title = result.finishedWhileAway ? `${formatTimeJa(result.endAt)}に終了しました` : '時間になりました！';
  }

  const minMinutes = GAME_CONFIG.minSessionSec / 60;
  const message = result.recorded
    ? `実働 ${formatDuration(result.activeSec * 1000)} を記録しました`
    : `${minMinutes}分未満のため、記録しませんでした`;

  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="result-title">
        <h2 id="result-title" className="dialog-title">
          {title}
        </h2>
        <p className="dialog-message">{message}</p>

        {result.recorded && (
          <div className="result-travel">
            <p>旅：{formatKm(result.distanceKm)} 進みました</p>
            {result.beans.total > 0 && (
              <p className="result-beans">
                豆 +{result.beans.total}粒
                <span className="result-beans-detail">{beansDetail(result.beans)}</span>
              </p>
            )}
            {result.arrivals.length > 0 && (
              <>
                <p className="result-travel-title">着いた首都</p>
                <ol className="arrival-list">
                  {result.arrivals.map((arrival, i) => {
                    const visit = visitLabel(result.visits[i]);
                    return (
                      <li key={`${arrival.capitalId}-${arrival.at}`} className="arrival-item">
                        <span className="arrival-head">
                          <span className="arrival-time">{formatTime(arrival.at)}</span>
                          {capitalLabel(arrival.capitalId)}
                          {visit && <span className="arrival-visit">{visit}</span>}
                        </span>
                        {arrival.souvenir && <SouvenirLine souvenir={arrival.souvenir} />}
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
            {result.completedLaps.map((lap) => (
              <p key={lap} className="result-lap">
                {lap}周目を回りきりました！
              </p>
            ))}
          </div>
        )}

        <button type="button" className="btn btn-primary btn-block" onClick={onClose} autoFocus>
          OK
        </button>
      </div>
    </div>
  );
}
