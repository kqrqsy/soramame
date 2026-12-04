import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/format';
import { activeMsAt, isPaused, remainingMsAt, type ActiveSession } from '../lib/session';

/** 表示を描き直す間隔（計算はいつも時刻の差から行う） */
const REFRESH_MS = 500;

interface Props {
  session: ActiveSession;
  onBack: () => void;
}

/**
 * 作業中にほかの画面を開いているときに、下のタブの上に出す細い帯（DESIGN.md §3.1）。
 * 「作業中 00:12 ・ 戻る」。押すと作業中の画面に戻る
 */
export function WorkingStrip({ session, onBack }: Props) {
  const now = useNow(REFRESH_MS);
  const paused = isPaused(session);
  const remaining = remainingMsAt(session, now);
  const clock = session.mode === 'countdown' && remaining !== null ? formatClock(remaining, 'ceil') : formatClock(activeMsAt(session, now));
  return (
    <button type="button" className={paused ? 'working-strip is-paused' : 'working-strip'} onClick={onBack}>
      <span className="working-strip-dot" aria-hidden="true" />
      <span className="working-strip-label">{paused ? '休憩中' : '作業中'}</span>
      <span className="working-strip-clock">{clock}</span>
      <span className="working-strip-back">・ 戻る</span>
    </button>
  );
}
