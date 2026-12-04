import { GAME_CONFIG } from '../../config/gameConfig';
import { capitalName, ROUTE } from '../../data/world';
import { useStamps } from '../../hooks/useCollection';
import { formatDayDate } from '../../lib/format';
import { passportSpreads, type StampEntry } from '../../lib/stamps';
import { StampMark } from '../StampMark';

/**
 * スタンプ帳（SPEC §11。DESIGN.md §5.3）：パスポートの見開きのように、左右のページを並べる。
 * 首都はルートの順に並べ、1ページに gameConfig の ui.stampsPerPage 個ずつ。ページの下にページ番号。
 * 首都ごとに、初めて着いた日と訪問回数。まだ着いていない首都は点線の枠だけを出す。
 * スタンプの色と傾きは、いままでどおり首都ごとに決める（StampMark）
 */
export function StampBook() {
  const stamps = useStamps();
  if (!stamps) return <p className="card-note">読み込み中…</p>;

  const capitals = [...new Set(ROUTE.stops)];
  const visited = capitals.filter((id) => stamps.has(id)).length;
  const spreads = passportSpreads(capitals, GAME_CONFIG.ui.stampsPerPage);

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        押したスタンプ <strong>{visited}</strong> / {capitals.length}
      </p>
      <div className="passport">
        {spreads.map((spread) => (
          <div key={spread.left.number} className="passport-spread">
            <PassportPage number={spread.left.number} ids={spread.left.ids} stamps={stamps} side="left" />
            <PassportPage number={spread.right.number} ids={spread.right.ids} stamps={stamps} side="right" />
          </div>
        ))}
      </div>
      <p className="card-note">スタンプの日付は、その首都に初めて着いた日です。旅を始めたときからの記録をもとにしています。</p>
    </div>
  );
}

/** パスポートの1ページ（スタンプを縦に並べ、下にページ番号） */
function PassportPage({
  number,
  ids,
  stamps,
  side,
}: {
  number: number;
  ids: ReadonlyArray<string>;
  stamps: ReadonlyMap<string, StampEntry>;
  side: 'left' | 'right';
}) {
  return (
    <section className={`passport-page is-${side}`} aria-label={`${number}ページ`}>
      <ul className="stamp-page">
        {ids.map((id) => {
          const stamp = stamps.get(id);
          return (
            <li key={id} className={stamp ? 'stamp-slot' : 'stamp-slot is-empty'}>
              <StampMark capitalId={id} at={stamp?.firstAt} size={68} />
              <span className="stamp-name">{capitalName(id)}</span>
              <span className="stamp-meta">{stamp ? `${formatDayDate(stamp.firstAt)}・${stamp.visits}回` : 'まだ'}</span>
            </li>
          );
        })}
      </ul>
      <span className="passport-page-number" aria-hidden="true">
        {number}
      </span>
    </section>
  );
}
