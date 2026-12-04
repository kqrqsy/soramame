import { useState } from 'react';
import { capitalLabel } from '../../data/world';
import { usePostcards } from '../../hooks/useCollection';
import { PostcardArt } from '../PostcardArt';

/** 一度に出すハガキの枚数（多いと絵を描くのに時間がかかるため） */
const PAGE_SIZE = 12;

/** ポストカード図鑑（SPEC §11・§14.2）：首都に着いた瞬間の空のハガキを、新しい順に並べる */
export function PostcardAlbum() {
  const cards = usePostcards();
  const [limit, setLimit] = useState(PAGE_SIZE);
  if (!cards) return <p className="card-note">読み込み中…</p>;

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        集めたハガキ <strong>{cards.length}</strong>枚
      </p>
      {cards.length === 0 && (
        <p className="card-note">まだありません。首都に着くと、着いた瞬間の空がハガキになって届きます。</p>
      )}
      <ul className="postcard-album">
        {cards.slice(0, limit).map((card) => (
          <li key={card.id} className="postcard-album-item">
            <PostcardArt
              capitalId={card.capitalId}
              at={card.at}
              weather={card.weather}
              loading={card.weatherStatus === 'pending'}
            />
            <span className="postcard-album-caption">
              {capitalLabel(card.capitalId)}・{card.lap}周目
            </span>
          </li>
        ))}
      </ul>
      {cards.length > limit && (
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setLimit(limit + PAGE_SIZE)}>
          もっと見る（あと{cards.length - limit}枚）
        </button>
      )}
    </div>
  );
}
