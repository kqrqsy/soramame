import { characterArtUrl, useCurrentCharacter } from '../hooks/useCharacters';
import { formatClock } from '../lib/format';

interface Props {
  /** 休憩を始めてからの時間（ミリ秒） */
  restMs: number;
}

/**
 * 休憩中の画面：キャラがカフェでひと休みしている（SPEC §4.3）。
 * 仮キャラはカフェの絵（cafe-resting.svg）。登録したキャラは「休憩中」の画像（なければ飛行中の画像）を、カフェの色の背景に出す
 */
export function RestScene({ restMs }: Props) {
  const character = useCurrentCharacter();
  const original = character.id === null;
  return (
    <div className="rest-scene">
      {original ? (
        <img draggable={false} className="rest-image" src={characterArtUrl(character, 'resting')} alt="カフェでひと休みしているキャラ" />
      ) : (
        <div className="rest-image rest-character-scene">
          <img draggable={false} className="rest-character" src={characterArtUrl(character, 'resting')} alt={`カフェでひと休みしている${character.name}`} />
        </div>
      )}
      <div className="rest-caption">
        <span>カフェで休憩中</span>
        <span className="rest-time">休憩 {formatClock(restMs)}</span>
      </div>
    </div>
  );
}
