import { GAME_CONFIG } from '../config/gameConfig';
import { capitalLabel, capitalName, ROUTE } from '../data/world';
import { useTravelRestartPending } from '../hooks/useTravelState';
import { formatKm } from '../lib/format';
import { travelPosition, type TravelState } from '../lib/travel';

interface Props {
  state: TravelState | undefined;
}

/** ホームの「現在地」（SPEC §5） */
export function TravelCard({ state }: Props) {
  const restarted = useTravelRestartPending();
  if (!state) {
    return (
      <div className="card travel-card">
        <div className="card-label">現在地</div>
        <div className="travel-place">…</div>
      </div>
    );
  }

  const position = travelPosition(state, ROUTE);
  const moving = position.progressKm > 0;
  const notStarted = state.totalKm === 0;

  return (
    <div className="card travel-card">
      <div className="travel-header">
        <span className="card-label">現在地</span>
        <span className="travel-lap">{state.lap}周目</span>
      </div>
      {restarted && (
        <p className="travel-restart">
          全世界の旅が始まりました！東京から出発します。これまでの記録・スタンプ・おみやげは、そのまま残っています。
        </p>
      )}

      {moving ? (
        <>
          <div className="travel-place">
            {capitalName(position.fromId)} <span className="travel-arrow">→</span> {capitalName(position.toId)}
          </div>
          <div
            className="travel-progress"
            role="progressbar"
            aria-label="次の首都までの進み具合"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(position.fraction * 100)}
          >
            <div className="travel-progress-bar" style={{ width: `${position.fraction * 100}%` }} />
          </div>
          <div className="card-note">
            {capitalLabel(position.toId)}まで あと {formatKm(position.remainingKm, 'ceil')}
          </div>
        </>
      ) : (
        <>
          <div className="travel-place">{capitalLabel(position.fromId)}</div>
          <div className="card-note">
            次は {capitalLabel(position.toId)}まで {formatKm(position.remainingKm, 'ceil')}
          </div>
        </>
      )}

      <div className="card-note">
        {notStarted
          ? `作業1分で${GAME_CONFIG.speedKmPerMin}km進みます`
          : `これまでに ${formatKm(state.totalKm)} 進みました`}
      </div>
    </div>
  );
}
