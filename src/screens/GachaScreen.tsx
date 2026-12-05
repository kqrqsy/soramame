import { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { AuraDetailDialog } from '../components/AuraDetailDialog';
import { AuraResultDialog } from '../components/AuraResultDialog';
import { CharacterPanel } from '../components/characters/CharacterPanel';
import { HelpTip } from '../components/HelpTip';
import { Icon } from '../components/Icon';
import { ItemIcon, ItemPreview } from '../components/ItemArt';
import { MultiGachaResult } from '../components/MultiGachaResult';
import { RarityBadge } from '../components/RarityBadge';
import { RARITIES, RARITY_LABELS, SEASON_LABELS, type Rarity, type Season } from '../data/auras';
import { auraItem, frameItem, gachaItemById, ITEM_KIND_LABELS, itemsOf, type GachaItem, type ItemKind } from '../data/gachaItems';
import { seasonAtTravel } from '../data/world';
import { equipAura, equipFrame, exchangeForItem, loadOwnedItemIds, pullGacha, pullGachaMulti } from '../db/auraRepo';
import { useEquippedAura, useEquippedFrame, useOwnedAuras, useOwnedFrames } from '../hooks/useAuras';
import { useNow } from '../hooks/useNow';
import { useTravelState } from '../hooks/useTravelState';
import { useWallet } from '../hooks/useWallet';
import { formatPercent } from '../lib/format';
import {
  exchangeCost,
  exchangeTargets,
  multiPullConfirmText,
  multiPullCount,
  multiPullLabel,
  ownsSecret,
  pickupLabel,
  rarityContentsText,
  type DrawOutcome,
} from '../lib/gacha';
import { gachaNotes } from '../lib/gachaNotes';
import { safely } from '../lib/safely';
import { activeMsAt, type ActiveSession } from '../lib/session';
import { pairHintText, setPartnerId } from '../lib/sets';
import type { TravelState } from '../lib/travel';
import { useTimerStore } from '../store/timerStore';

/** ガチャ・交換の結果の画面に出す内容 */
interface ResultState {
  item: GachaItem;
  kind: 'gacha' | 'exchange';
  isNew: boolean;
  fragments: number;
  equipped: boolean;
  /** 下に足して出す文（おそろい・実績） */
  notes: string[];
}

/** まとめ引きの結果の画面に出す内容（DESIGN.md §11.1） */
interface MultiResultState {
  outcomes: DrawOutcome[];
  /** 自動で装備したもの（オーラ・枠） */
  equipped: GachaItem[];
  notes: string[];
}

/** まだ持っていないシークレットは、名前を出さない（SPEC §8.4） */
const HIDDEN_NAME = '？？？';

/** 季節ピックアップの表示を新しくする間隔（ミリ秒）。作業中は現在地が動くので、ときどき見直す */
const SEASON_REFRESH_MS = 60_000;

/**
 * いまの季節（SPEC §7.4）。作業中なら、この作業で進んだ分も足した場所で決める。
 * 旅の状態を読み込み中なら undefined、熱帯なら null
 */
function currentSeason(saved: TravelState | undefined, active: ActiveSession | null, now: number): Season | null | undefined {
  if (!saved) return undefined;
  return seasonAtTravel(saved, active ? activeMsAt(active, now) : 0, new Date(now));
}

/** 上の切り替え：ガチャ／オーラ／枠／キャラ（DESIGN-UPDATE-2 §6.1） */
type View = 'gacha' | 'aura' | 'frame' | 'character';

const VIEWS: Array<{ id: View; label: string; title: string }> = [
  { id: 'gacha', label: 'ガチャ', title: 'ガチャ' },
  { id: 'aura', label: 'オーラ', title: 'オーラ' },
  { id: 'frame', label: '枠', title: 'アイコン枠' },
  { id: 'character', label: 'キャラ', title: 'キャラ' },
];

/**
 * ガチャの画面（下のタブ「ガチャ」）。上の切り替えで4つに分ける（DESIGN-UPDATE-2 §6.1）
 * - ガチャ：豆とかけら、ガチャのボタン（1回・まとめて）、季節ピックアップ、出る確率
 * - オーラ：装備中のオーラの見本、持っているオーラ、かけらで交換（オーラ）
 * - 枠：装備中の枠の見本、持っている枠、かけらで交換（枠）
 * - キャラ：キャラの切り替え・登録・解放（SPEC §9）
 */
export function GachaScreen() {
  const [view, setView] = useState<View>('gacha');
  const wallet = useWallet();
  const ownedAuras = useOwnedAuras();
  const ownedFrames = useOwnedFrames();
  const equippedAura = useEquippedAura();
  const equippedFrame = useEquippedFrame();
  const active = useTimerStore((s) => s.active);
  const travel = useTravelState();
  const now = useNow(SEASON_REFRESH_MS);
  const season = currentSeason(travel, active, now);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResultState | null>(null);
  const [resultSerial, setResultSerial] = useState(0);
  const [multiResult, setMultiResult] = useState<MultiResultState | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const ownedRows = [...(ownedAuras ?? []), ...(ownedFrames ?? [])];
  const ownedIds = new Set(ownedRows.map((row) => row.id));
  const countById = new Map(ownedRows.map((row) => [row.id, row.count]));
  const beans = wallet?.beans ?? 0;
  const fragments = wallet?.fragments ?? 0;
  const cost = GAME_CONFIG.gacha.cost;
  const canPull = wallet !== undefined && beans >= cost && !busy;
  // いまの豆でまとめて引ける回数（2回以上のときだけ「まとめて」のボタンを出す。DESIGN.md §11.1）
  const multiCount = multiPullCount(beans);
  const showMulti = wallet !== undefined && multiCount >= 2;
  // 豆が足りないときに押したら、少しの間「豆があと○粒たりません」と出す
  const [shortNotice, setShortNotice] = useState<string | null>(null);
  const shortTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(shortTimer.current), []);
  function showShort() {
    setShortNotice(`豆があと${cost - beans}粒たりません`);
    window.clearTimeout(shortTimer.current);
    shortTimer.current = window.setTimeout(() => setShortNotice(null), GAME_CONFIG.ui.noticeMs);
  }
  const detail = detailId ? gachaItemById(detailId) : undefined;
  const equippedIdOf = (kind: ItemKind) => (kind === 'aura' ? equippedAura?.id : equippedFrame?.id) ?? null;
  /** 手に入れたあとに足して出す文（おそろい・コレクションの実績）。before は手に入れる前に持っていたもの */
  const notesFor = (before: ReadonlySet<string>, gained: ReadonlyArray<GachaItem>) =>
    gachaNotes(before, new Set([...before, ...gained.map((item) => item.id)]));

  async function handlePull() {
    if (busy) return;
    setBusy(true);
    setResult(null);
    await safely(async () => {
      // 季節ピックアップ（SPEC §7.4）：引いた瞬間の現在地と日付で季節を決める
      const before = await loadOwnedItemIds();
      const pulled = await pullGacha({ season: currentSeason(travel, useTimerStore.getState().active, Date.now()) ?? null });
      if (!pulled.ok) {
        window.alert(`豆が足りません（1回${cost}粒）`);
        return;
      }
      setResultSerial((n) => n + 1);
      setResult({ kind: 'gacha', equipped: pulled.equipped, notes: notesFor(before, [pulled.outcome.item]), ...pulled.outcome });
    });
    setBusy(false);
  }

  /** まとめて count 回引く（DESIGN.md §11.1）。押したら「豆○粒で N回引きます」と確かめる */
  async function handleMulti(count: number) {
    if (busy || count < 2) return;
    if (!window.confirm(multiPullConfirmText(count))) return;
    setBusy(true);
    await safely(async () => {
      // 季節ピックアップは、押した瞬間の現在地と日付で決め、N回とも同じにする
      const pickupSeason = currentSeason(travel, useTimerStore.getState().active, Date.now()) ?? null;
      const before = await loadOwnedItemIds();
      const pulled = await pullGachaMulti({ count, season: pickupSeason });
      if (!pulled.ok) {
        window.alert(`豆が足りません（${count}回で${(cost * count).toLocaleString()}粒）`);
        return;
      }
      setMultiResult(null);
      setResultSerial((n) => n + 1);
      const equipped = [pulled.equippedAura, pulled.equippedFrame].filter((item): item is GachaItem => item !== null);
      const notes = notesFor(before, pulled.outcomes.map((o) => o.item));
      setMultiResult({ outcomes: pulled.outcomes, equipped, notes });
    });
    setBusy(false);
  }

  async function handleExchange(item: GachaItem) {
    const name = item.rarity === 'SECRET' ? HIDDEN_NAME : item.name;
    if (!window.confirm(`かけら${exchangeCost(item)}個で${ITEM_KIND_LABELS[item.kind]}「${name}」と交換しますか？`)) return;
    setBusy(true);
    await safely(async () => {
      const before = await loadOwnedItemIds();
      const exchanged = await exchangeForItem(item.id);
      if (!exchanged.ok) {
        window.alert('交換できませんでした。かけらの数を確かめてください。');
        return;
      }
      const notes = notesFor(before, [exchanged.item]);
      setResult({ kind: 'exchange', item: exchanged.item, isNew: true, fragments: 0, equipped: exchanged.equipped, notes });
    });
    setBusy(false);
  }

  async function handleEquip(kind: ItemKind, id: string | null) {
    await safely(() => (kind === 'aura' ? equipAura(id) : equipFrame(id)));
    setDetailId(null);
  }

  const current = VIEWS.find((v) => v.id === view) ?? VIEWS[0]!;

  return (
    <section className="screen aura-screen">
      <h1 className="screen-title">{current.title}</h1>

      <div className="segmented aura-views" role="tablist" aria-label="ガチャ・オーラ・枠・キャラの切り替え">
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

      <div className="wallet-row">
        <div className="card wallet-item">
          <div className="card-label">
            <Icon name="bean" size={16} /> 豆
            <HelpTip
              label="豆"
              text={`${GAME_CONFIG.beans.perKm}km進むごとに1粒、首都に着くと${GAME_CONFIG.beans.onArrival}粒。作業中にたまった豆は、作業を終えたときに入ります。`}
            />
          </div>
          <div className="wallet-value">{wallet ? `${beans.toLocaleString()}粒` : '…'}</div>
        </div>
        <div className="card wallet-item">
          <div className="card-label">
            <Icon name="sparkle" size={16} /> かけら
            <HelpTip label="かけら" text="オーラ・枠がかぶったときにもらえます。オーラと枠のどちらの交換にも使えます。" />
          </div>
          <div className="wallet-value">{wallet ? `${fragments.toLocaleString()}個` : '…'}</div>
        </div>
      </div>

      {view === 'character' && <CharacterPanel />}

      {view === 'gacha' && (
        <div className="card gacha-card">
          <div className="gacha-head">
            <h2 className="section-title">ガチャ</h2>
            <span className="gacha-sub">オーラとアイコン枠が出ます</span>
          </div>
          <div className="gacha-buttons">
            {/* まとめて引く（2回以上引けるとき。金色のメインのボタン。DESIGN.md §11.1） */}
            {showMulti && (
              <button type="button" className="btn btn-primary btn-large btn-block" disabled={busy} onClick={() => void handleMulti(multiCount)}>
                <Icon name="sparkle" />
                {multiPullLabel(multiCount)}
              </button>
            )}
            {/* 豆が足りないときも、押せないボタンにはしない。押すと「あと○粒たりません」と出す（DESIGN.md §4.5） */}
            <button
              type="button"
              className={showMulti ? 'btn btn-outline-gold btn-block' : 'btn btn-primary btn-large btn-block'}
              disabled={wallet === undefined || busy}
              onClick={() => (canPull ? void handlePull() : showShort())}
            >
              {!showMulti && <Icon name="sparkle" />}
              1回引く（{cost}粒）
            </button>
          </div>
          {shortNotice && (
            <p className="gacha-short" role="status">
              {shortNotice}
            </p>
          )}
          {wallet && beans < cost && (
            <div className="gacha-meter">
              <span className="meter" aria-hidden="true">
                <span className="meter-fill" style={{ width: `${(beans / cost) * 100}%` }} />
              </span>
              <span className="gacha-meter-text">
                いま {beans}/{cost} ・ あと{cost - beans}粒で引けます
              </span>
            </div>
          )}
          {season !== undefined && (
            <p className="season-pickup">
              {season ? (
                <>
                  <span className="season-pickup-label">季節ピックアップ・{SEASON_LABELS[season]}</span>
                  {pickupLabel(season)}が出やすくなっています
                </>
              ) : (
                'いまは熱帯にいるので、季節ピックアップはありません'
              )}
            </p>
          )}
          <details className="rate-details">
            <summary>出る確率</summary>
            <ul className="rate-list">
              {RARITIES.map((rarity) => {
                // シークレットは、1つ持つまで「？？？ 1%」だけ（オーラか枠か、何種あるかも出さない。DESIGN-UPDATE-2 §6.2）
                const hidden = rarity === 'SECRET' && !ownsSecret(ownedIds);
                return (
                  <li key={rarity}>
                    <span>{hidden ? HIDDEN_NAME : RARITY_LABELS[rarity]}</span>
                    {!hidden && <span className="rate-contents">{rarityContentsText(rarity)}</span>}
                    <span>{formatPercent(GAME_CONFIG.gacha.rates[rarity])}</span>
                  </li>
                );
              })}
            </ul>
            <p className="card-note">
              まずレア度が決まり、そのレア度のオーラとアイコン枠を合わせた中から1つが出ます。同じレア度の中では、どれも同じ確率です。ただし季節ピックアップのものは、同じレア度のほかのものの
              {GAME_CONFIG.gacha.seasonalPickupWeight}倍出やすくなります。季節は、いまいる場所と日付で決まります（南半球では季節が逆、熱帯ではピックアップなし）。もう持っているものが出たら、かけらになります。
            </p>
          </details>
        </div>
      )}

      {(view === 'aura' || view === 'frame') && (
        <ItemsPanel
          kind={view}
          ownedIds={ownedIds}
          equippedId={equippedIdOf(view)}
          pairId={setPartnerId(equippedIdOf(view === 'aura' ? 'frame' : 'aura') ?? '') ?? null}
          equipped={view === 'aura' ? (equippedAura === undefined ? undefined : equippedAura && auraItem(equippedAura)) : equippedFrame === undefined ? undefined : equippedFrame && frameItem(equippedFrame)}
          loaded={(view === 'aura' ? ownedAuras : ownedFrames) !== undefined}
          fragments={fragments}
          busy={busy}
          onSelect={setDetailId}
          onUnequip={() => void handleEquip(view, null)}
          onExchange={(item) => void handleExchange(item)}
        />
      )}

      {result && (
        <AuraResultDialog
          // 「もう1回引く」のたびに、搭乗券から出し直す
          key={resultSerial}
          {...result}
          onClose={() => setResult(null)}
          onAgain={result.kind === 'gacha' && beans >= cost ? handlePull : undefined}
        />
      )}

      {multiResult && (
        <MultiGachaResult
          // 「もう一度」のたびに、裏向きから出し直す
          key={resultSerial}
          outcomes={multiResult.outcomes}
          equipped={multiResult.equipped}
          notes={multiResult.notes}
          againCount={multiCount}
          onAgain={() => void handleMulti(multiCount)}
          onClose={() => setMultiResult(null)}
        />
      )}

      {detail && (
        <AuraDetailDialog
          item={detail}
          count={countById.get(detail.id) ?? 0}
          equipped={equippedIdOf(detail.kind) === detail.id}
          pairHint={pairHintText(detail.id, ownedIds)}
          onEquip={() => void handleEquip(detail.kind, detail.id)}
          onUnequip={() => void handleEquip(detail.kind, null)}
          onClose={() => setDetailId(null)}
        />
      )}
    </section>
  );
}

/** 「オーラ」「枠」の中身：装備中の見本・持っているもの（レア度ごと）・かけらで交換 */
function ItemsPanel({
  kind,
  ownedIds,
  equippedId,
  pairId,
  equipped,
  loaded,
  fragments,
  busy,
  onSelect,
  onUnequip,
  onExchange,
}: {
  kind: ItemKind;
  ownedIds: ReadonlySet<string>;
  equippedId: string | null;
  /** もう一方（オーラなら枠）の装備中のものと、おそろいの組になる相手。なければ null（DESIGN-UPDATE-3 §2.3） */
  pairId: string | null;
  /** 装備中のもの。何も装備していなければ null、読み込み中は undefined */
  equipped: GachaItem | null | undefined;
  loaded: boolean;
  fragments: number;
  busy: boolean;
  onSelect: (id: string) => void;
  onUnequip: () => void;
  onExchange: (item: GachaItem) => void;
}) {
  const label = kind === 'aura' ? 'オーラ' : '枠';
  const secretOpen = ownsSecret(ownedIds, kind);
  const shownRarities = RARITIES.filter((rarity) => rarity !== 'SECRET' || secretOpen);
  const ownedCount = itemsOf(kind).filter((item) => ownedIds.has(item.id)).length;
  const targets = exchangeTargets(ownedIds, kind);
  return (
    <>
      <div className="card equipped-card">
        <div className="equipped-head">
          <div className="card-label">
            装備中の{label}
            <HelpTip
              label={label}
              text={
                kind === 'aura'
                  ? '作業中の地図で、キャラの通った跡に出ます。'
                  : '作業中の地図のキャラの丸と、ホームのアイコンに付きます。そらまめには付きません。'
              }
            />
          </div>
          {equipped && (
            <button type="button" className="btn btn-text" onClick={onUnequip}>
              外す
            </button>
          )}
        </div>
        {equipped ? (
          <>
            <ItemPreview item={equipped} className="equipped-preview" />
            <div className="aura-result-name">
              <RarityBadge rarity={equipped.rarity} />
              <span>{equipped.name}</span>
            </div>
          </>
        ) : (
          <p className="card-note">{equipped === undefined ? '…' : 'いまは何も装備していません'}</p>
        )}
      </div>

      <div className="card">
        <h2 className="section-title">持っている{label}</h2>
        {loaded && ownedCount === 0 && <p className="card-note">まだありません。ガチャを引いてみましょう。</p>}
        {shownRarities.map((rarity) => (
          <OwnedGroup
            key={rarity}
            kind={kind}
            rarity={rarity}
            ownedIds={ownedIds}
            equippedId={equippedId}
            pairId={pairId}
            onSelect={onSelect}
          />
        ))}
      </div>

      <details className="card exchange-card">
        <summary className="section-title">かけらで交換（{label}）</summary>
        <p className="card-note">まだ持っていない{label}を選んで、かけらと交換できます。</p>
        {targets.length === 0 ? (
          <p className="card-note">交換できる{label}はありません。</p>
        ) : (
          <ul className="exchange-list">
            {targets.map((item) => {
              const price = exchangeCost(item);
              return (
                <li key={item.id} className="exchange-row">
                  <RarityBadge rarity={item.rarity} />
                  <span className="exchange-name">
                    {item.rarity === 'SECRET' ? HIDDEN_NAME : item.name}
                    {item.id === pairId && <PairTag itemId={item.id} ownedIds={ownedIds} />}
                  </span>
                  <span className="exchange-cost">かけら{price}</span>
                  <button
                    type="button"
                    className="btn btn-secondary exchange-button"
                    disabled={busy || fragments < price}
                    onClick={() => onExchange(item)}
                  >
                    交換
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </details>
    </>
  );
}

/** 持っているオーラ・枠を、レア度ごとに並べる */
function OwnedGroup({
  kind,
  rarity,
  ownedIds,
  equippedId,
  pairId,
  onSelect,
}: {
  kind: ItemKind;
  rarity: Rarity;
  ownedIds: ReadonlySet<string>;
  equippedId: string | null;
  pairId: string | null;
  onSelect: (id: string) => void;
}) {
  const all = itemsOf(kind, rarity);
  const mine = all.filter((item) => ownedIds.has(item.id));
  return (
    <div className={rarity === 'SECRET' ? 'owned-group is-secret' : 'owned-group'}>
      <div className="owned-group-head">
        <RarityBadge rarity={rarity} />
        {rarity === 'SECRET' && <span className="owned-series">幻想郷シリーズ</span>}
        <span className="owned-count">
          {mine.length} / {all.length}
        </span>
      </div>
      {mine.length > 0 && (
        <ul className="owned-grid">
          {mine.map((item) => (
            <li key={item.id} className="owned-cell">
              <button
                type="button"
                className={item.id === equippedId ? 'owned-tile is-equipped' : 'owned-tile'}
                onClick={() => onSelect(item.id)}
              >
                <ItemIcon item={item} />
                <span className="owned-name">{item.name}</span>
                {item.id === equippedId && <span className="owned-equipped">装備中</span>}
              </button>
              {/* 装備中のものと組になる相手には「おそろい」の札（ボタンの中にボタンを入れないよう、となりに重ねる） */}
              {item.id === pairId && <PairTag itemId={item.id} ownedIds={ownedIds} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 「おそろい」の小さな札。押すと「○○と一緒に装備すると『春そろい』」と出す（DESIGN-UPDATE-3 §2.3） */
function PairTag({ itemId, ownedIds }: { itemId: string; ownedIds: ReadonlySet<string> }) {
  const text = pairHintText(itemId, ownedIds);
  if (!text) return null;
  return <HelpTip className="pair-tag" tag="おそろい" label="おそろい" text={text} />;
}
