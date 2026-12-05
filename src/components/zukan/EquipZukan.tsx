import { useState } from 'react';
import { RARITIES, type Rarity } from '../../data/auras';
import { itemsOf, type ItemKind } from '../../data/gachaItems';
import type { OwnedAuraRow } from '../../db/db';
import { useOwnedAuras, useOwnedFrames } from '../../hooks/useAuras';
import { formatDayDate } from '../../lib/format';
import { ownsSecret } from '../../lib/gacha';
import { AuraIcon } from '../AuraCanvas';
import { FrameBadge } from '../FrameArt';
import { HelpTip } from '../HelpTip';
import { ItemIcon } from '../ItemArt';
import { RarityBadge } from '../RarityBadge';

/** まだ持っていないシークレットは、名前もシルエットも出さない（SPEC §8.4） */
const HIDDEN_NAME = '？？？';

/** 図鑑「装備」の中の切り替え（DESIGN-UPDATE-2 §6.4） */
type EquipView = 'aura' | 'frame';

const VIEWS: Array<{ id: EquipView; label: string }> = [
  { id: 'aura', label: 'オーラ' },
  { id: 'frame', label: 'アイコン枠' },
];

/** 図鑑の「装備」：オーラ／アイコン枠 を切り替えて見る */
export function EquipZukan() {
  const [view, setView] = useState<EquipView>('aura');
  const auras = useOwnedAuras();
  const frames = useOwnedFrames();
  return (
    <>
      <div className="segmented zukan-subviews" role="tablist" aria-label="オーラとアイコン枠の切り替え">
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
          if (row) {
            return (
              <li key={item.id} className={`owned-tile zukan-tile ${edge}`}>
                <ItemIcon item={item} />
                <span className="owned-name">{item.name}</span>
                <span className="zukan-date">{formatDayDate(row.obtainedAt)}</span>
              </li>
            );
          }
          if (secret) {
            return (
              <li key={item.id} className={`owned-tile zukan-tile ${edge} is-unknown`}>
                <span className="aura-icon is-hidden" aria-hidden="true">
                  ？
                </span>
                <span className="owned-name">{HIDDEN_NAME}</span>
              </li>
            );
          }
          return (
            <li key={item.id} className={`owned-tile zukan-tile ${edge} is-unknown`}>
              {item.kind === 'aura' ? (
                <AuraIcon aura={item.aura} className="is-silhouette" />
              ) : (
                <span className="aura-icon frame-icon" aria-hidden="true">
                  <FrameBadge frame={item.frame} silhouette className="frame-icon-badge" />
                </span>
              )}
              <span className="owned-name">{item.name}</span>
              <span className="zukan-date">まだ</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
