import { setEquippedTitleId } from '../../db/recordRepo';
import { useOwnedItemIds } from '../../hooks/useAuras';
import { useAchievements, useEquippedTitleId } from '../../hooks/useRecords';
import { ACHIEVEMENT_CATEGORIES, isHiddenAchievement, type AchievementDef, type AchievementStatus } from '../../lib/achievements';
import { formatDayDate } from '../../lib/format';
import { HelpTip } from '../HelpTip';

/** 進み具合の数の書き方（時間は小数1けたまで、ほかは整数） */
function formatProgress(value: number, unit: string): string {
  const shown = unit === '時間' ? Math.floor(value * 10) / 10 : Math.floor(value);
  return `${shown.toLocaleString('ja-JP')}${unit}`;
}

/**
 * 実績・称号（SPEC §17）：分類ごとに実績を並べ、達成したものは達成日と称号を出す。
 * 達成した実績の称号を1つ選ぶと、ホームに出る（キャラができるフェーズ8からは、キャラ名の下に出す）。
 */
export function AchievementsView() {
  const achievements = useAchievements();
  const equippedId = useEquippedTitleId();
  const ownedIds = useOwnedItemIds();
  if (!achievements || equippedId === undefined || !ownedIds) return <p className="card-note">読み込み中…</p>;

  const { defs, status } = achievements;
  const available = defs.filter((d) => d.available);
  const achievedCount = available.filter((d) => status.get(d.id)?.achievedAt != null).length;
  const equipped = defs.find((d) => d.id === equippedId && status.get(d.id)?.achievedAt != null);

  return (
    <div className="achievements">
      <div className="card title-card">
        <span className="card-label">
          いまの称号
          <HelpTip label="称号" text="達成した実績の「称号にする」を押すと、ホームのキャラ名の下に出ます。" />
        </span>
        <p className="title-card-value">{equipped ? equipped.title : 'なし'}</p>
        {equipped ? (
          <button type="button" className="btn btn-secondary btn-small" onClick={() => void setEquippedTitleId(null)}>
            称号を外す
          </button>
        ) : null}
      </div>

      <p className="zukan-progress">
        達成した実績 <strong>{achievedCount}</strong> / {available.length}
      </p>

      {ACHIEVEMENT_CATEGORIES.map((category) => (
        <section key={category.id} className="card achievement-group">
          <h2 className="stats-card-title">{category.label}</h2>
          <ul className="achievement-list">
            {defs
              .filter((d) => d.category === category.id)
              .map((def) => (
                <AchievementItem
                  key={def.id}
                  def={def}
                  status={status.get(def.id) ?? { achievedAt: null, progress: 0 }}
                  equipped={def.id === equipped?.id}
                  hidden={isHiddenAchievement(def, ownedIds)}
                />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AchievementItem({
  def,
  status,
  equipped,
  hidden,
}: {
  def: AchievementDef;
  status: AchievementStatus;
  equipped: boolean;
  /** シークレットを1つ持つまでは、名前・条件・進み具合を出さず「？？？」にする（DESIGN-UPDATE-3 §3.2） */
  hidden: boolean;
}) {
  if (hidden) {
    return (
      <li className="achievement is-hidden">
        <span className="achievement-mark" aria-hidden="true">
          ☆
        </span>
        <div className="achievement-body">
          <p className="achievement-name">？？？</p>
          <p className="achievement-desc">シークレットを1つ手に入れると、わかります</p>
        </div>
      </li>
    );
  }
  const achieved = status.achievedAt !== null;
  let className = 'achievement';
  if (achieved) className += ' is-achieved';
  if (!def.available) className += ' is-locked';

  return (
    <li className={className}>
      <span className="achievement-mark" aria-hidden="true">
        {achieved ? '★' : '☆'}
      </span>
      <div className="achievement-body">
        <p className="achievement-name">
          {def.name}
          {!def.available && <span className="achievement-tag">準備中</span>}
        </p>
        <p className="achievement-desc">{def.description}</p>

        {achieved ? (
          <div className="achievement-done">
            <span className="achievement-date">{formatDayDate(status.achievedAt!)} 達成</span>
            <span className="achievement-title">称号「{def.title}」</span>
            {equipped ? (
              <span className="achievement-equipped">選んでいます</span>
            ) : (
              <button type="button" className="btn btn-text btn-small" onClick={() => void setEquippedTitleId(def.id)}>
                称号にする
              </button>
            )}
          </div>
        ) : (
          def.available &&
          def.goal > 1 && (
            <div className="achievement-progress">
              <span className="achievement-track" aria-hidden="true">
                <span className="achievement-fill" style={{ width: `${Math.min(100, (status.progress / def.goal) * 100)}%` }} />
              </span>
              <span className="achievement-count">
                {formatProgress(status.progress, def.unit)} / {formatProgress(def.goal, def.unit)}
              </span>
            </div>
          )
        )}
      </div>
    </li>
  );
}
