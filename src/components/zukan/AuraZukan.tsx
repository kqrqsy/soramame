import { AURAS, RARITIES, type Rarity } from '../../data/auras';
import type { OwnedAuraRow } from '../../db/db';
import { useOwnedAuras } from '../../hooks/useAuras';
import { formatDayDate } from '../../lib/format';
import { ownsSecret } from '../../lib/gacha';
import { AuraIcon } from '../AuraCanvas';
import { RarityBadge } from '../RarityBadge';
import { HelpTip } from '../HelpTip';

/** まだ持っていないシークレットは、名前もシルエットも出さない（SPEC §8.4） */
const HIDDEN_NAME = '？？？';

/**
 * オーラ図鑑（SPEC §11）
 * - 持っているオーラ：絵・名前・入手日
 * - まだ持っていないオーラ：影（シルエット）と名前
 * - シークレット：1つ持つまでは欄ごと出さない。持ったら、まだのものは「？？？」（影も出さない）
 */
export function AuraZukan() {
  const owned = useOwnedAuras();
  if (!owned) return <p className="card-note">読み込み中…</p>;

  const byId = new Map(owned.map((row) => [row.id, row]));
  const secretOpen = ownsSecret(new Set(byId.keys()));
  const rarities = RARITIES.filter((rarity) => rarity !== 'SECRET' || secretOpen);
  const shown = AURAS.filter((aura) => rarities.includes(aura.rarity));
  const ownedCount = shown.filter((aura) => byId.has(aura.id)).length;

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        集めたオーラ <strong>{ownedCount}</strong> / {shown.length}種
        <HelpTip label="オーラの図鑑" text="まだ持っていないオーラは影だけを出しています。ガチャか、かけらとの交換で手に入ります。" />
      </p>
      {rarities.map((rarity) => (
        <AuraGroup key={rarity} rarity={rarity} byId={byId} />
      ))}
    </div>
  );
}

function AuraGroup({ rarity, byId }: { rarity: Rarity; byId: ReadonlyMap<string, OwnedAuraRow> }) {
  const all = AURAS.filter((aura) => aura.rarity === rarity);
  const mine = all.filter((aura) => byId.has(aura.id)).length;
  const secret = rarity === 'SECRET';
  // カードの上の辺に引く、レア度の色の線（DESIGN.md §5.3）
  const edge = `rarity-edge-${rarity.toLowerCase()}`;
  return (
    <div className={secret ? 'owned-group is-secret' : 'owned-group'}>
      <div className="owned-group-head">
        <RarityBadge rarity={rarity} />
        {secret && <span className="owned-series">幻想郷シリーズ</span>}
        <span className="owned-count">
          {mine} / {all.length}
        </span>
      </div>
      <ul className="owned-grid">
        {all.map((aura) => {
          const row = byId.get(aura.id);
          if (row) {
            return (
              <li key={aura.id} className={`owned-tile zukan-tile ${edge}`}>
                <AuraIcon aura={aura} />
                <span className="owned-name">{aura.name}</span>
                <span className="zukan-date">{formatDayDate(row.obtainedAt)}</span>
              </li>
            );
          }
          if (secret) {
            return (
              <li key={aura.id} className={`owned-tile zukan-tile ${edge} is-unknown`}>
                <span className="aura-icon is-hidden" aria-hidden="true">
                  ？
                </span>
                <span className="owned-name">{HIDDEN_NAME}</span>
              </li>
            );
          }
          return (
            <li key={aura.id} className={`owned-tile zukan-tile ${edge} is-unknown`}>
              <AuraIcon aura={aura} className="is-silhouette" />
              <span className="owned-name">{aura.name}</span>
              <span className="zukan-date">まだ</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
