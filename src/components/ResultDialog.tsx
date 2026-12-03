import { GAME_CONFIG } from '../config/gameConfig';
import { capitalLabel } from '../data/world';
import { formatDuration, formatKm, formatTime, formatTimeJa } from '../lib/format';
import type { FinishResult } from '../store/timerStore';

interface Props {
  result: FinishResult;
  onClose: () => void;
}

/** 作業を終えたときに出る結果のお知らせ */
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
                <span className="result-beans-detail">
                  （移動 {result.beans.distance}粒{result.beans.arrival > 0 && `・到着 ${result.beans.arrival}粒`}）
                </span>
              </p>
            )}
            {result.arrivals.length > 0 && (
              <>
                <p className="result-travel-title">着いた首都</p>
                <ol className="arrival-list">
                  {result.arrivals.map((arrival) => (
                    <li key={`${arrival.capitalId}-${arrival.at}`}>
                      <span className="arrival-time">{formatTime(arrival.at)}</span>
                      {capitalLabel(arrival.capitalId)}
                    </li>
                  ))}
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
