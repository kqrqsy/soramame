import { GAME_CONFIG } from '../config/gameConfig';
import { formatDuration, formatTimeJa } from '../lib/format';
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
        <button type="button" className="btn btn-primary btn-block" onClick={onClose} autoFocus>
          OK
        </button>
      </div>
    </div>
  );
}
