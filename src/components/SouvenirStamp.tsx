import { GAME_CONFIG } from '../config/gameConfig';
import { souvenirById } from '../data/souvenirData';
import type { ArrivalSouvenir } from '../lib/souvenir';
import { SouvenirIcon } from './SouvenirIcon';

/** 切手の右上の札（NEW!・豆＋10・準備中） */
function kindLabel(souvenir: ArrivalSouvenir): string {
  if (souvenir.kind === 'new') return 'NEW!';
  if (souvenir.kind === 'duplicate') return `豆＋${GAME_CONFIG.beans.onDuplicateSouvenir}`;
  return '準備中';
}

/**
 * 到着の入国カードに出す、おみやげの切手（DESIGN.md §5.1。B案）。
 * ふちがギザギザの切手（CSS の mask）に、おみやげの絵・赤い★・名前。右上に「NEW!」（赤）・「豆＋10」・「準備中」（灰色）。
 * 準備中（出典を確かめていない）のときは名前を出さない（SPEC §18.3）
 */
export function SouvenirStamp({ souvenir }: { souvenir: ArrivalSouvenir }) {
  const data = souvenir.souvenirId ? souvenirById(souvenir.souvenirId) : undefined;
  const ready = data !== undefined;
  return (
    <div className={`souvenir-stamp is-${souvenir.kind}`}>
      <div className="souvenir-stamp-paper perforated">
        <SouvenirIcon star={souvenir.star} state={ready ? 'owned' : 'notReady'} size={36} />
        <span className="souvenir-stamp-stars" aria-label={`★${souvenir.star}`}>
          {'★'.repeat(souvenir.star)}
        </span>
        <span className="souvenir-stamp-name">{ready ? data.name : 'おみやげ'}</span>
      </div>
      <span className="souvenir-stamp-kind">{kindLabel(souvenir)}</span>
    </div>
  );
}
