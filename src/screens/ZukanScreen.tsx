import { useState } from 'react';
import { EquipZukan } from '../components/zukan/EquipZukan';
import { PostcardAlbum } from '../components/zukan/PostcardAlbum';
import { SouvenirZukan } from '../components/zukan/SouvenirZukan';
import { StampBook } from '../components/zukan/StampBook';
import { VisitedWorldMap } from '../components/zukan/VisitedWorldMap';

type ZukanView = 'equip' | 'souvenir' | 'map' | 'stamp' | 'postcard';

const VIEWS: Array<{ id: ZukanView; label: string }> = [
  { id: 'equip', label: '装備' },
  { id: 'souvenir', label: 'おみやげ' },
  { id: 'map', label: '地図' },
  { id: 'stamp', label: 'スタンプ' },
  { id: 'postcard', label: 'ハガキ' },
];

/** 図鑑の画面：装備（オーラ・アイコン枠）／おみやげ／世界地図（塗りつぶし）／スタンプ帳／ポストカードを切り替えて見る（SPEC §11） */
export function ZukanScreen() {
  const [view, setView] = useState<ZukanView>('equip');
  return (
    <section className="screen zukan-screen">
      <h1 className="screen-title">図鑑</h1>
      <div className="segmented zukan-tabs" role="tablist" aria-label="図鑑の種類">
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
      {view === 'equip' && <EquipZukan />}
      {view === 'souvenir' && <SouvenirZukan />}
      {view === 'map' && <VisitedWorldMap />}
      {view === 'stamp' && <StampBook />}
      {view === 'postcard' && <PostcardAlbum />}
    </section>
  );
}
