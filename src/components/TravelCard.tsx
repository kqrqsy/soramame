import { capitalName, countryOfCapital, ROUTE } from '../data/world';
import { useTravelRestartPending } from '../hooks/useTravelState';
import { formatKm } from '../lib/format';
import { minutesToArrival, travelPosition, type TravelState } from '../lib/travel';

interface Props {
  state: TravelState | undefined;
}

/** ホームの「いまの旅」（SPEC §5・DESIGN.md §4.1）：出発地 → 次の首都と、「次は ○○ あと○km」のカード */
export function TravelCard({ state }: Props) {
  const restarted = useTravelRestartPending();
  if (!state) {
    return (
      <div className="card travel-card">
        <div className="travel-label">いまの旅</div>
        <div className="travel-place">…</div>
      </div>
    );
  }

  const position = travelPosition(state, ROUTE);
  const nextName = capitalName(position.toId);
  const nextCountry = countryOfCapital(position.toId)?.nameJa;

  return (
    <div className="card travel-card">
      <div className="travel-label">いまの旅 ・ {state.lap}周目</div>
      {restarted && (
        <p className="travel-restart">
          全世界の旅が始まりました！東京から出発します。これまでの記録・スタンプ・おみやげは、そのまま残っています。
        </p>
      )}
      <div className="travel-place">
        {capitalName(position.fromId)} <span className="travel-arrow">→</span> {nextName}
      </div>

      <div className="next-card">
        <div className="next-top">
          <span className="next-label">次は</span>
          <span className="next-km">
            あと <span className="display">{formatKm(position.remainingKm, 'ceil')}</span>
          </span>
        </div>
        <div className="next-name display">{nextName}</div>
        {nextCountry && nextCountry !== nextName && <div className="next-country">{nextCountry}</div>}
        <div
          className="next-progress"
          role="progressbar"
          aria-label="次の首都までの進み具合"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(position.fraction * 100)}
        >
          <div className="next-progress-bar" style={{ width: `${position.fraction * 100}%` }} />
        </div>
        <div className="next-eta">約{minutesToArrival(position.remainingKm)}分</div>
      </div>

      <div className="travel-total">これまで {formatKm(state.totalKm)}</div>
    </div>
  );
}
