import { useState } from 'react';
import { RARITIES, type Rarity } from '../../data/auras';
import { gachaItemById, itemsOf, type GachaItem, type ItemKind } from '../../data/gachaItems';
import type { ItemSet } from '../../data/sets';
import type { OwnedAuraRow } from '../../db/db';
import { useOwnedAuras, useOwnedFrames } from '../../hooks/useAuras';
import { useAchievements } from '../../hooks/useRecords';
import { formatDayDate } from '../../lib/format';
import { ownsSecret } from '../../lib/gacha';
import { isSecretSet, NORMAL_SETS, setLabel, visibleSets } from '../../lib/sets';
import { AuraIcon } from '../AuraCanvas';
import { FrameBadge } from '../FrameArt';
import { HelpTip } from '../HelpTip';
import { ItemIcon } from '../ItemArt';
import { RarityBadge } from '../RarityBadge';

/** まだ持っていないシークレットは、名前もシルエットも出さない（SPEC §8.4） */
const HIDDEN_NAME = '？？？';

/** 図鑑「装備」の中の切り替え（DESIGN-UPDATE-2 §6.4・DESIGN-UPDATE-3 §2.3） */
type EquipView = 'aura' | 'frame' | 'set';

const VIEWS: Array<{ id: EquipView; label: string }> = [
  { id: 'aura', label: 'オーラ' },
  { id: 'frame', label: 'アイコン枠' },
  { id: 'set', label: 'おそろい' },
];

/** 図鑑の「装備」：オーラ／アイコン枠／おそろい を切り替えて見る */
export function EquipZukan() {
  const [view, setView] = useState<EquipView>('aura');
  const auras = useOwnedAuras();
  const frames = useOwnedFrames();
  return (
    <>
      <div className="segmented zukan-subviews" role="tablist" aria-label="オーラ・アイコン枠・おそろいの切り替え">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={v.id === view}
            className={v.id === view ? 'segment is-selected' : 'segment'}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
      {view === 'aura' && <ItemZukan kind="aura" owned={auras} />}
      {view === 'frame' && <ItemZukan kind="frame" owned={frames} />}
      {view === 'set' && <SetZukan owned={auras && frames ? [...auras, ...frames] : undefined} />}
    </>
  );
}

/**
 * オーラ・アイコン枠の図鑑（SPEC §11・DESIGN-UPDATE-2 §6.4）
 * - 持っているもの：絵・名前・入手日（枠は、灰色の丸に色つきの枠）
 * - まだ持っていないもの：影（シルエット）と名前
 * - シークレット：その種類のシークレットを1つ持つまでは欄ごと出さない。持ったら、まだのものは「？？？」（影も出さない）
 */
function ItemZukan({ kind, owned }: { kind: ItemKind; owned: OwnedAuraRow[] | undefined }) {
  if (!owned) return <p className="card-note">読み込み中…</p>;

  const byId = new Map(owned.map((row) => [row.id, row]));
  const secretOpen = ownsSecret(new Set(byId.keys()), kind);
  const rarities = RARITIES.filter((rarity) => rarity !== 'SECRET' || secretOpen);
  const normal = itemsOf(kind).filter((item) => item.rarity !== 'SECRET');
  const secret = itemsOf(kind, 'SECRET');
  const countOwned = (list: ReadonlyArray<{ id: string }>) => list.filter((item) => byId.has(item.id)).length;
  const label = kind === 'aura' ? 'オーラ' : '枠';

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        集めた{label} <strong>{countOwned(normal)}</strong> / {normal.length}種
        {secretOpen && (
          <span className="zukan-progress-secret">
            ＋シークレット {countOwned(secret)} / {secret.length}
          </span>
        )}
        <HelpTip
          label={`${label}の図鑑`}
          text={`まだ持っていない${label}は影だけを出しています。ガチャか、かけらとの交換で手に入ります。`}
        />
      </p>
      {rarities.map((rarity) => (
        <ItemGroup key={rarity} kind={kind} rarity={rarity} byId={byId} />
      ))}
    </div>
  );
}

function ItemGroup({ kind, rarity, byId }: { kind: ItemKind; rarity: Rarity; byId: ReadonlyMap<string, OwnedAuraRow> }) {
  const all = itemsOf(kind, rarity);
  const mine = all.filter((item) => byId.has(item.id)).length;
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
        {all.map((item) => {
          const row = byId.get(item.id);
          const hidden = !row && secret;
          return (
            <li key={item.id} className={row ? `owned-tile zukan-tile ${edge}` : `owned-tile zukan-tile ${edge} is-unknown`}>
              <ItemFace item={item} owned={row !== undefined} />
              <span className="owned-name">{hidden ? HIDDEN_NAME : item.name}</span>
              {!hidden && <span className="zukan-date">{row ? formatDayDate(row.obtainedAt) : 'まだ'}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * 図鑑に出す、オーラ・枠の小さな絵。
 * 持っているもの：絵。まだ持っていないもの：影（シルエット）。まだ持っていないシークレット：「？」（影も出さない）
 */
function ItemFace({ item, owned }: { item: GachaItem; owned: boolean }) {
  if (owned) return <ItemIcon item={item} />;
  if (item.rarity === 'SECRET') {
    return (
      <span className="aura-icon is-hidden" aria-hidden="true">
        ？
      </span>
    );
  }
  return item.kind === 'aura' ? (
    <AuraIcon aura={item.aura} className="is-silhouette" />
  ) : (
    <span className="aura-icon frame-icon" aria-hidden="true">
      <FrameBadge frame={item.frame} silhouette className="frame-icon-badge" />
    </span>
  );
}

/**
 * おそろいの図鑑（DESIGN-UPDATE-3 §2.3）：組ごとに、オーラと枠の見本・持っているか・称号をもらった日を並べる。
 * シークレットの組は、シークレット（オーラか枠）を1つ持つまで欄ごと出さない。
 * 出たあとも、持っていないシークレットは「？？？」、組の名前も、組の2つのうち1つも持っていなければ「？？？」
 */
function SetZukan({ owned }: { owned: OwnedAuraRow[] | undefined }) {
  const achievements = useAchievements();
  if (!owned || !achievements) return <p className="card-note">読み込み中…</p>;

  const ownedIds = new Set(owned.map((row) => row.id));
  const sets = visibleSets(ownedIds);
  const achievedAt = (set: ItemSet) => achievements.status.get(`set-${set.id}`)?.achievedAt ?? null;
  const secretSets = sets.filter(isSecretSet);
  const countAchieved = (list: ReadonlyArray<ItemSet>) => list.filter((set) => achievedAt(set) !== null).length;

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        称号をもらったおそろい <strong>{countAchieved(NORMAL_SETS)}</strong> / {NORMAL_SETS.length}組
        {secretSets.length > 0 && (
          <span className="zukan-progress-secret">
            ＋シークレット {countAchieved(secretSets)} / {secretSets.length}
          </span>
        )}
        <HelpTip
          label="おそろい"
          text="組のオーラと枠を両方とも装備して、そらまめ以外のキャラで作業を終えると、組の名前が称号になります。"
        />
      </p>
      <ul className="set-list">
        {sets.map((set) => (
          <SetRow key={set.id} set={set} ownedIds={ownedIds} achievedAt={achievedAt(set)} />
        ))}
      </ul>
    </div>
  );
}

function SetRow({ set, ownedIds, achievedAt }: { set: ItemSet; ownedIds: ReadonlySet<string>; achievedAt: number | null }) {
  const aura = gachaItemById(set.auraId);
  const frame = gachaItemById(set.frameId);
  if (!aura || !frame) return null;
  const secret = isSecretSet(set);
  return (
    <li className={secret ? 'set-row is-secret' : 'set-row'}>
      <div className="set-row-head">
        <span className="set-name">{setLabel(set, ownedIds)}</span>
        <span className={achievedAt !== null ? 'set-date is-achieved' : 'set-date'}>
          {achievedAt !== null ? `称号 ${formatDayDate(achievedAt)}` : '称号はまだ'}
        </span>
      </div>
      <div className="set-pair">
        <SetItem item={aura} owned={ownedIds.has(aura.id)} />
        <span className="set-times" aria-hidden="true">
          ×
        </span>
        <SetItem item={frame} owned={ownedIds.has(frame.id)} />
      </div>
    </li>
  );
}

function SetItem({ item, owned }: { item: GachaItem; owned: boolean }) {
  const hidden = !owned && item.rarity === 'SECRET';
  return (
    <div className={owned ? 'set-item' : 'set-item is-unknown'}>
      <ItemFace item={item} owned={owned} />
      <span className="set-item-text">
        <span className="set-item-name">{hidden ? HIDDEN_NAME : item.name}</span>
        <span className="set-item-state">{owned ? '持っている' : 'まだ'}</span>
      </span>
    </div>
  );
}
