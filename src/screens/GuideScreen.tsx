import { useMemo } from 'react';
import { useOwnedItemIds } from '../hooks/useAuras';
import { ownsSecret } from '../lib/gacha';
import { guideSections, type GuideBlock } from '../lib/guide';

interface Props {
  /** 設定の画面に戻る */
  onBack: () => void;
}

/**
 * 使い方の画面（設定の一番上の「使い方を見る」から開く。SPEC §3.1）。
 * 見出しを押すと、その見出しの説明が開く。中身と数字は src/lib/guide.ts で作る
 */
export function GuideScreen({ onBack }: Props) {
  const ownedIds = useOwnedItemIds();
  // シークレット（オーラ・枠どちらでも）を1つも持っていない間は、使い方にもシークレットの名前を出さない（SPEC §8.4）
  const secretOpen = ownsSecret(ownedIds ?? new Set<string>());
  const sections = useMemo(() => guideSections({ secretOpen }), [secretOpen]);

  return (
    <section className="screen guide">
      <button type="button" className="btn btn-text" onClick={onBack}>
        ‹ 設定に戻る
      </button>
      <h1 className="screen-title">使い方</h1>
      <p className="card-note">見出しを押すと、くわしい説明が開きます。</p>

      {sections.map((section) => (
        <details key={section.id} className="card guide-section" open={section.id === 'start'}>
          <summary className="guide-summary">{section.title}</summary>
          <div className="guide-body">
            {section.blocks.map((block, index) => (
              <GuideBlockView key={index} block={block} />
            ))}
          </div>
        </details>
      ))}

      <button type="button" className="btn btn-secondary btn-block" onClick={onBack}>
        設定に戻る
      </button>
    </section>
  );
}

/** 使い方のひとかたまり（小見出し・文・番号つきの手順・箇条書き・表）を出す */
function GuideBlockView({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case 'heading':
      return <h3 className="guide-heading">{block.text}</h3>;
    case 'text':
      return <p className="guide-text">{block.text}</p>;
    case 'steps':
      return (
        <ol className="guide-steps">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      );
    case 'list':
      return (
        <ul className="guide-list">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <table className="guide-table">
          <thead>
            <tr>
              {block.head.map((cell) => (
                <th key={cell} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
  }
}
