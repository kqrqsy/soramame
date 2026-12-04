import { GAME_CONFIG } from '../config/gameConfig';
import { ACHIEVEMENT_CONTEXT } from '../data/achievementContext';
import { capitalLabel } from '../data/world';
import { achievementDefs } from '../lib/achievements';
import { formatDuration, formatKm, formatTime, formatTimeJa } from '../lib/format';
import type { BestUpdate } from '../lib/stats';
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

/** 自己ベストの種類の名前 */
const BEST_LABELS: Record<BestUpdate['kind'], string> = {
  session: '1回の作業',
  day: '1日の作業',
  week: '1週間の作業',
};

/** 着いた首都の、スタンプの一言 */
function visitLabel(visit: number | undefined): string | null {
  if (visit === undefined) return null;
  return visit === 1 ? 'スタンプ ゲット！' : `スタンプ ${visit}回目`;
}

/**
 * 作業を終えたときに出る結果のお知らせ。
 * 着いた首都ごとに、手に入れたおみやげとスタンプも出す（アプリを閉じている間に着いた首都の分も、ここで見られる。SPEC §14.1）
 * 新しく達成した実績と、更新した自己ベストも出す（SPEC §16.3・§17）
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

  const defs = result.achievements.length > 0 ? achievementDefs(ACHIEVEMENT_CONTEXT) : [];
  const achieved = result.achievements.flatMap((id) => defs.filter((d) => d.id === id));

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

        {achieved.length > 0 && (
          <div className="result-awards">
            <p className="result-travel-title">実績達成！</p>
            <ul className="result-award-list">
              {achieved.map((def) => (
                <li key={def.id}>
                  <span className="result-award-name">★ {def.name}</span>
                  <span className="result-award-sub">称号「{def.title}」が選べます</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {result.bestUpdates.length > 0 && (
          <div className="result-awards">
            <p className="result-travel-title">自己ベスト更新！</p>
            <ul className="result-award-list">
              {result.bestUpdates.map((update) => (
                <li key={update.kind}>
                  <span className="result-award-name">
                    {BEST_LABELS[update.kind]} {formatDuration(update.ms)}
                  </span>
                  <span className="result-award-sub">これまで {formatDuration(update.previousMs)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button type="button" className="btn btn-primary btn-block" onClick={onClose} autoFocus>
          OK
        </button>
      </div>
    </div>
  );
}
