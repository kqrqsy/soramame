import { GAME_CONFIG } from '../config/gameConfig';
import { souvenirById } from '../data/souvenirData';
import type { ArrivalSouvenir } from '../lib/souvenir';
import { SouvenirIcon, SouvenirStars } from './SouvenirIcon';

/** 結果の札（新しい・かぶり・準備中） */
function kindLabel(souvenir: ArrivalSouvenir): string {
  if (souvenir.kind === 'new') return 'NEW!';
  if (souvenir.kind === 'duplicate') return `かぶり 豆+${GAME_CONFIG.beans.onDuplicateSouvenir}`;
  return `豆+${GAME_CONFIG.beans.onSouvenirNotReady}`;
}

/**
 * 着いた首都で手に入れたおみやげの1行（★・名前・新しいか／かぶりか）。
 * おみやげが準備中のとき（出典を確かめていないとき）は「おみやげ準備中」と出す（SPEC §18.3）。
 */
export function SouvenirLine({ souvenir, className }: { souvenir: ArrivalSouvenir; className?: string }) {
  const data = souvenir.souvenirId ? souvenirById(souvenir.souvenirId) : undefined;
  const ready = data !== undefined;
  return (
    <div className={`souvenir-line is-${souvenir.kind}${className ? ` ${className}` : ''}`}>
      <SouvenirIcon star={souvenir.star} state={ready ? 'owned' : 'notReady'} size={32} />
      <span className="souvenir-line-text">
        <SouvenirStars star={souvenir.star} />
        <span className="souvenir-line-name">{ready ? data.name : 'おみやげ準備中'}</span>
      </span>
      <span className="souvenir-line-kind">{kindLabel(souvenir)}</span>
    </div>
  );
}
