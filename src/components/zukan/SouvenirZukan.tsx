import { useState } from 'react';
import { SOUVENIRS, souvenirsOfCountry, type SouvenirData } from '../../data/souvenirData';
import { capitalLabel, ROUTE_COUNTRIES } from '../../data/world';
import { useOwnedSouvenirs } from '../../hooks/useCollection';
import { formatDayDate } from '../../lib/format';
import { SOUVENIR_STARS, type OwnedSouvenirRow } from '../../lib/souvenir';
import { SouvenirIcon, SouvenirStars } from '../SouvenirIcon';

/**
 * おみやげ図鑑（SPEC §11）
 * - 持っているおみやげ：★・名前。押すと説明・入手日・入手した首都・出典
 * - まだ持っていないおみやげ：影（シルエット）と「？？？」
 * - 出典を確かめていない★：「準備中」
 * 国は、ルートで初めて通る順に並べる。
 * DESIGN.md §5.3：1つずつ切手の枠（ふちがギザギザ）に入れ、★は赤
 */
export function SouvenirZukan() {
  const owned = useOwnedSouvenirs();
  const [detail, setDetail] = useState<{ data: SouvenirData; row: OwnedSouvenirRow } | null>(null);
  if (!owned) return <p className="card-note">読み込み中…</p>;

  const byId = new Map(owned.map((row) => [row.id, row]));
  const ownedCount = SOUVENIRS.filter((s) => byId.has(s.id)).length;

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        集めたおみやげ <strong>{ownedCount}</strong> / {SOUVENIRS.length}種
      </p>
      <p className="card-note">
        首都に着くたびに1つもらえます（★1 50%・★2 30%・★3 20%）。かぶったときと、「準備中」の★を引いたときは豆10粒です。
      </p>
      {SOUVENIRS.length === 0 && (
        <p className="card-note">いまは、出典を確かめたおみやげがまだありません。確かめたものから、ここに出てきます。</p>
      )}

      <ul className="souvenir-countries">
        {ROUTE_COUNTRIES.map((country) => {
          const items = souvenirsOfCountry(country.code);
          const mine = items.filter((s) => s && byId.has(s.id)).length;
          return (
            <li key={country.code} className="souvenir-country">
              <div className="souvenir-country-head">
                <span className="souvenir-country-name">{country.nameJa}</span>
                <span className="owned-count">{mine} / 3</span>
              </div>
              <ul className="souvenir-slots">
                {SOUVENIR_STARS.map((star, i) => {
                  const data = items[i];
                  const row = data ? byId.get(data.id) : undefined;
                  if (data && row) {
                    return (
                      <li key={star}>
                        <button type="button" className="souvenir-slot perforated" onClick={() => setDetail({ data, row })}>
                          <SouvenirIcon star={star} />
                          <SouvenirStars star={star} />
                          <span className="souvenir-slot-name">{data.name}</span>
                        </button>
                      </li>
                    );
                  }
                  return (
                    <li key={star}>
                      <div className="souvenir-slot perforated is-unknown">
                        <SouvenirIcon star={star} state={data ? 'silhouette' : 'notReady'} />
                        <SouvenirStars star={star} />
                        <span className="souvenir-slot-name">{data ? '？？？' : '準備中'}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>

      {detail && <SouvenirDetailDialog data={detail.data} row={detail.row} onClose={() => setDetail(null)} />}
    </div>
  );
}

/** 持っているおみやげの説明 */
function SouvenirDetailDialog({ data, row, onClose }: { data: SouvenirData; row: OwnedSouvenirRow; onClose: () => void }) {
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog souvenir-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="souvenir-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <SouvenirIcon star={data.star} size={72} />
        <SouvenirStars star={data.star} />
        <h2 id="souvenir-detail-title" className="dialog-title">
          {data.name}
        </h2>
        <p className="souvenir-detail-text">{data.description}</p>
        <dl className="souvenir-detail-meta">
          <div>
            <dt>入手日</dt>
            <dd>{formatDayDate(row.firstAt)}</dd>
          </div>
          <div>
            <dt>入手した首都</dt>
            <dd>{capitalLabel(row.firstCapitalId)}</dd>
          </div>
          <div>
            <dt>手に入れた回数</dt>
            <dd>{row.count}回</dd>
          </div>
        </dl>
        <p className="souvenir-detail-source">
          出典：
          <a href={data.source.url} target="_blank" rel="noopener noreferrer">
            {data.source.title}
          </a>
        </p>
        <button type="button" className="btn btn-secondary btn-block" onClick={onClose} autoFocus>
          閉じる
        </button>
      </div>
    </div>
  );
}
