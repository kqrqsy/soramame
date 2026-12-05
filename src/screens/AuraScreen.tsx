import { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { AuraIcon, AuraPreview } from '../components/AuraCanvas';
import { AuraDetailDialog } from '../components/AuraDetailDialog';
import { AuraResultDialog } from '../components/AuraResultDialog';
import { CharacterPanel } from '../components/characters/CharacterPanel';
import { HelpTip } from '../components/HelpTip';
import { Icon } from '../components/Icon';
import { MultiGachaResult } from '../components/MultiGachaResult';
import { RarityBadge } from '../components/RarityBadge';
import { AURAS, auraById, RARITIES, RARITY_LABELS, SEASON_LABELS, type Aura, type Rarity, type Season } from '../data/auras';
import { seasonAtTravel } from '../data/world';
import { equipAura, exchangeForAura, pullGacha, pullGachaMulti } from '../db/auraRepo';
import { useEquippedAura, useOwnedAuras } from '../hooks/useAuras';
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
  pickupAura,
  type DrawOutcome,
} from '../lib/gacha';
import { safely } from '../lib/safely';
import { activeMsAt, type ActiveSession } from '../lib/session';
import type { TravelState } from '../lib/travel';
import { useTimerStore } from '../store/timerStore';

/** ガチャ・交換の結果の画面に出す内容 */
interface ResultState {
  aura: Aura;
  kind: 'gacha' | 'exchange';
  isNew: boolean;
  fragments: number;
  equipped: boolean;
}

/** まとめ引きの結果の画面に出す内容（DESIGN.md §11.1） */
interface MultiResultState {
  outcomes: DrawOutcome[];
  equipped: Aura | null;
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

/** 上の切り替え：オーラ／キャラ（どちらも豆を使う。SPEC §8・§9） */
type View = 'aura' | 'character';

const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'aura', label: 'オーラ' },
  { id: 'character', label: 'キャラ' },
];

/**
 * オーラの画面：豆とかけら、ガチャ、装備、持っているオーラ、かけらで交換（SPEC §7・§8）。
 * 上の切り替えで「キャラ」にすると、キャラの切り替え・登録・解放（SPEC §9）。
 */
export function AuraScreen() {
  const [view, setView] = useState<View>('aura');
  const wallet = useWallet();
  const owned = useOwnedAuras();
  const equipped = useEquippedAura();
  const active = useTimerStore((s) => s.active);
  const travel = useTravelState();
  const now = useNow(SEASON_REFRESH_MS);
  const season = currentSeason(travel, active, now);
  const pickup = season ? pickupAura(season) : undefined;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResultState | null>(null);
  const [resultSerial, setResultSerial] = useState(0);
  const [multiResult, setMultiResult] = useState<MultiResultState | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const ownedIds = new Set((owned ?? []).map((row) => row.id));
  const countById = new Map((owned ?? []).map((row) => [row.id, row.count]));
  const secretOpen = ownsSecret(ownedIds);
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
  const detail = detailId ? auraById(detailId) : undefined;

  async function handlePull() {
    if (busy) return;
    setBusy(true);
    setResult(null);
    await safely(async () => {
      // 季節ピックアップ（SPEC §7.4）：引いた瞬間の現在地と日付で季節を決める
      const pulled = await pullGacha({ season: currentSeason(travel, useTimerStore.getState().active, Date.now()) ?? null });
      if (!pulled.ok) {
        window.alert(`豆が足りません（1回${cost}粒）`);
        return;
      }
      setResultSerial((n) => n + 1);
      setResult({ kind: 'gacha', equipped: pulled.equipped, ...pulled.outcome });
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
      const season = currentSeason(travel, useTimerStore.getState().active, Date.now()) ?? null;
      const pulled = await pullGachaMulti({ count, season });
      if (!pulled.ok) {
        window.alert(`豆が足りません（${count}回で${(cost * count).toLocaleString()}粒）`);
        return;
      }
      setMultiResult(null);
      setResultSerial((n) => n + 1);
      setMultiResult({ outcomes: pulled.outcomes, equipped: pulled.equipped });
    });
    setBusy(false);
  }

  async function handleExchange(aura: Aura) {
    const name = aura.rarity === 'SECRET' ? HIDDEN_NAME : aura.name;
    if (!window.confirm(`かけら${exchangeCost(aura)}個で「${name}」と交換しますか？`)) return;
    setBusy(true);
    await safely(async () => {
      const exchanged = await exchangeForAura(aura.id);
      if (!exchanged.ok) {
        window.alert('交換できませんでした。かけらの数を確かめてください。');
        return;
      }
      setResult({ kind: 'exchange', aura: exchanged.aura, isNew: true, fragments: 0, equipped: exchanged.equipped });
    });
    setBusy(false);
  }

  async function handleEquip(id: string | null) {
    await safely(() => equipAura(id));
    setDetailId(null);
  }

  const targets = exchangeTargets(ownedIds);
  const shownRarities = RARITIES.filter((rarity) => rarity !== 'SECRET' || secretOpen);

  return (
    <section className="screen aura-screen">
      <h1 className="screen-title">{view === 'aura' ? 'オーラ' : 'キャラ'}</h1>

      <div className="segmented aura-views" role="tablist" aria-label="オーラとキャラの切り替え">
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
          </div>
          <div className="wallet-value">{wallet ? `${fragments.toLocaleString()}個` : '…'}</div>
        </div>
      </div>

      {view === 'character' ? (
        <CharacterPanel />
      ) : (
        <>
          <div className="card gacha-card">
            <div className="gacha-head">
              <h2 className="section-title">ガチャ</h2>
            </div>
            <div className="gacha-buttons">
              {/* まとめて引く（2回以上引けるとき。金色のメインのボタン。DESIGN.md §11.1） */}
              {showMulti && (
                <button
                  type="button"
                  className="btn btn-primary btn-large btn-block"
                  disabled={busy}
                  onClick={() => void handleMulti(multiCount)}
                >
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
                {season && pickup ? (
                  <>
                    <span className="season-pickup-label">季節ピックアップ・{SEASON_LABELS[season]}</span>
                    「{pickup.name}」が出やすくなっています
                  </>
                ) : (
                  'いまは熱帯にいるので、季節ピックアップはありません'
                )}
              </p>
            )}
            <details className="rate-details">
              <summary>出る確率</summary>
              <ul className="rate-list">
                {RARITIES.map((rarity) => (
                  <li key={rarity}>
                    <span>{rarity === 'SECRET' && !secretOpen ? HIDDEN_NAME : RARITY_LABELS[rarity]}</span>
                    <span>{formatPercent(GAME_CONFIG.gacha.rates[rarity])}</span>
                  </li>
                ))}
              </ul>
              <p className="card-note">
                同じレア度の中では、どれも同じ確率です。ただし季節ピックアップのオーラは、同じレア度のほかのオーラの
                {GAME_CONFIG.gacha.seasonalPickupWeight}倍出やすくなります。季節は、いまいる場所と日付で決まります（南半球では季節が逆、熱帯ではピックアップなし）。もう持っているオーラが出たら、かけらになります。
              </p>
            </details>
          </div>

          <div className="card equipped-card">
            <div className="equipped-head">
              <div className="card-label">
                装備中のオーラ
                <HelpTip label="オーラ" text="作業中の地図で、キャラの通った跡に出ます。" />
              </div>
              {equipped && (
                <button type="button" className="btn btn-text" onClick={() => handleEquip(null)}>
                  外す
                </button>
              )}
            </div>
            {equipped ? (
              <>
                <AuraPreview aura={equipped} className="equipped-preview" />
                <div className="aura-result-name">
                  <RarityBadge rarity={equipped.rarity} />
                  <span>{equipped.name}</span>
                </div>
              </>
            ) : (
              <p className="card-note">
                {equipped === undefined
                  ? '…'
                  : 'いまは何も装備していません'}
              </p>
            )}
          </div>

          <div className="card">
            <h2 className="section-title">持っているオーラ</h2>
            {owned && owned.length === 0 && <p className="card-note">まだありません。ガチャを引いてみましょう。</p>}
            {shownRarities.map((rarity) => (
              <OwnedGroup
                key={rarity}
                rarity={rarity}
                ownedIds={ownedIds}
                equippedId={equipped?.id ?? null}
                onSelect={setDetailId}
              />
            ))}
          </div>

          <details className="card exchange-card">
            <summary className="section-title">かけらで交換</summary>
            <p className="card-note">まだ持っていないオーラを選んで、かけらと交換できます。</p>
            {targets.length === 0 ? (
              <p className="card-note">交換できるオーラはありません。</p>
            ) : (
              <ul className="exchange-list">
                {targets.map((aura) => {
                  const price = exchangeCost(aura);
                  return (
                    <li key={aura.id} className="exchange-row">
                      <RarityBadge rarity={aura.rarity} />
                      <span className="exchange-name">{aura.rarity === 'SECRET' ? HIDDEN_NAME : aura.name}</span>
                      <span className="exchange-cost">かけら{price}</span>
                      <button
                        type="button"
                        className="btn btn-secondary exchange-button"
                        disabled={busy || fragments < price}
                        onClick={() => handleExchange(aura)}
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
          againCount={multiCount}
          onAgain={() => void handleMulti(multiCount)}
          onClose={() => setMultiResult(null)}
        />
      )}

      {detail && (
        <AuraDetailDialog
          aura={detail}
          count={countById.get(detail.id) ?? 0}
          equipped={equipped?.id === detail.id}
          onEquip={() => handleEquip(detail.id)}
          onUnequip={() => handleEquip(null)}
          onClose={() => setDetailId(null)}
        />
      )}
    </section>
  );
}

/** 持っているオーラを、レア度ごとに並べる */
function OwnedGroup({
  rarity,
  ownedIds,
  equippedId,
  onSelect,
}: {
  rarity: Rarity;
  ownedIds: ReadonlySet<string>;
  equippedId: string | null;
  onSelect: (id: string) => void;
}) {
  const all = AURAS.filter((aura) => aura.rarity === rarity);
  const mine = all.filter((aura) => ownedIds.has(aura.id));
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
          {mine.map((aura) => (
            <li key={aura.id}>
              <button
                type="button"
                className={aura.id === equippedId ? 'owned-tile is-equipped' : 'owned-tile'}
                onClick={() => onSelect(aura.id)}
              >
                <AuraIcon aura={aura} />
                <span className="owned-name">{aura.name}</span>
                {aura.id === equippedId && <span className="owned-equipped">装備中</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
