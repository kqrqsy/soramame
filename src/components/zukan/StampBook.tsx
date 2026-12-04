import { capitalName, ROUTE } from '../../data/world';
import { useStamps } from '../../hooks/useCollection';
import { formatDayDate } from '../../lib/format';
import { StampMark } from '../StampMark';

/**
 * スタンプ帳（SPEC §11）：パスポート風。首都ごとに、初めて着いた日と訪問回数。
 * 首都はルートの順に並べ、まだ着いていない首都は点線の枠だけを出す。
 */
export function StampBook() {
  const stamps = useStamps();
  if (!stamps) return <p className="card-note">読み込み中…</p>;

  const capitals = [...new Set(ROUTE.stops)];
  const visited = capitals.filter((id) => stamps.has(id)).length;

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        押したスタンプ <strong>{visited}</strong> / {capitals.length}
      </p>
      <ul className="stamp-page">
        {capitals.map((id) => {
          const stamp = stamps.get(id);
          return (
            <li key={id} className={stamp ? 'stamp-slot' : 'stamp-slot is-empty'}>
              <StampMark capitalId={id} at={stamp?.firstAt} />
              <span className="stamp-name">{capitalName(id)}</span>
              <span className="stamp-meta">{stamp ? `${formatDayDate(stamp.firstAt)}・${stamp.visits}回` : 'まだ'}</span>
            </li>
          );
        })}
      </ul>
      <p className="card-note">スタンプの日付は、その首都に初めて着いた日です。旅を始めたときからの記録をもとにしています。</p>
    </div>
  );
}
