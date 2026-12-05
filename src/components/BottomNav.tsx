import { Icon, type IconName } from './Icon';

export type Tab = 'home' | 'aura' | 'zukan' | 'history' | 'settings';

/** 画面の一覧（作業中の「メニュー」でも使う） */
export const TABS: ReadonlyArray<{ id: Tab; label: string; icon: IconName }> = [
  { id: 'home', label: 'ホーム', icon: 'home' },
  { id: 'aura', label: 'ガチャ', icon: 'sparkle' },
  { id: 'zukan', label: '図鑑', icon: 'book' },
  { id: 'history', label: '記録', icon: 'list' },
  { id: 'settings', label: '設定', icon: 'gear' },
];

interface Props {
  current: Tab;
  onChange: (tab: Tab) => void;
  /** 作業中なら、ホームに印を付ける */
  working: boolean;
}

/** 画面の下にある切り替えボタン */
export function BottomNav({ current, onChange, working }: Props) {
  return (
    <nav className="bottom-nav" aria-label="画面の切り替え">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={tab.id === current ? 'nav-item is-current' : 'nav-item'}
          aria-current={tab.id === current ? 'page' : undefined}
          onClick={() => onChange(tab.id)}
        >
          <span className="nav-icon">
            <Icon name={tab.icon} />
            {tab.id === 'home' && working && <span className="nav-badge" aria-label="作業中" />}
          </span>
          <span className="nav-label">{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}
