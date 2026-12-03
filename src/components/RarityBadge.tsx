import { RARITY_LABELS, type Rarity } from '../data/auras';

/** レア度の小さな札（N・R・SR・SSR・シークレット） */
export function RarityBadge({ rarity }: { rarity: Rarity }) {
  return <span className={`rarity-badge rarity-${rarity.toLowerCase()}`}>{RARITY_LABELS[rarity]}</span>;
}
