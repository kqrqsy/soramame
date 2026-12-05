import { useEffect, useState } from 'react';
import { GAME_CONFIG } from '../../config/gameConfig';
import {
  CHARACTER_SAVE_ERROR_MESSAGES,
  deleteCharacter,
  registerCharacter,
  updateCharacter,
  type CharacterSaveError,
} from '../../db/characterRepo';
import { db } from '../../db/db';
import { useCharacters } from '../../hooks/useCharacters';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import {
  CHARACTER_IMAGE_SLOTS,
  CHARACTER_NAME_ERROR_MESSAGES,
  imageMaxPxFor,
  unlockCost,
  type CharacterImageKind,
  type CharacterImages,
} from '../../lib/character';
import { safely } from '../../lib/safely';
import { RestPostcard } from '../RestScene';
import { shrinkImage } from './shrinkImage';

interface Props {
  /** 変えるキャラの番号。新しく登録するときは null */
  characterId: number | null;
  onClose: () => void;
}

const EMPTY_IMAGES: CharacterImages<Blob | null> = { flying: null, resting: null, arrival: null, icon: null };

function errorMessage(reason: CharacterSaveError | 'notFound'): string {
  if (reason === 'noFlyingImage') return CHARACTER_SAVE_ERROR_MESSAGES.noFlyingImage;
  if (reason === 'notFound') return 'このキャラは見つかりませんでした';
  return CHARACTER_NAME_ERROR_MESSAGES[reason];
}

/**
 * キャラの登録・変更（SPEC §9.3）：名前と、飛行中（必須）・休憩中・到着ポーズ・アイコンの画像を、端末から読み込む。
 * 画像は小さくしてから、この端末の中にだけ保存する。変更のときは、削除もできる。
 */
export function CharacterForm({ characterId, onClose }: Props) {
  const editing = characterId !== null;
  const { unlockCount } = useCharacters();
  const [loaded, setLoaded] = useState(!editing);
  const [name, setName] = useState('');
  const [images, setImages] = useState<CharacterImages<Blob | null>>(EMPTY_IMAGES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<CharacterImageKind | null>(null);

  // 変えるときは、いまの名前と画像を読み込んでおく
  useEffect(() => {
    if (characterId === null) return;
    let cancelled = false;
    void db.characters.get(characterId).then((row) => {
      if (cancelled || !row) return;
      setName(row.name);
      setImages(row.images);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [characterId]);

  async function handlePick(kind: CharacterImageKind, file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setImageError(null);
    try {
      const shrunk = await shrinkImage(file, imageMaxPxFor(kind));
      setImages((prev) => ({ ...prev, [kind]: shrunk }));
      setError(null);
    } catch (e) {
      console.error(e);
      setImageError(kind);
    }
    setBusy(false);
  }

  async function handleSave() {
    setBusy(true);
    await safely(async () => {
      const result = editing ? await updateCharacter(characterId, { name, images }) : await registerCharacter({ name, images });
      if (!result.ok) {
        setError(errorMessage(result.reason));
        return;
      }
      onClose();
    });
    setBusy(false);
  }

  async function handleDelete() {
    if (characterId === null) return;
    const message = `「${name}」を削除しますか？\n解放に使った豆は戻りません。このキャラのハガキは、仮キャラ（そらまめ）の絵になります。`;
    if (!window.confirm(message)) return;
    setBusy(true);
    await safely(async () => {
      await deleteCharacter(characterId);
      onClose();
    });
    setBusy(false);
  }

  let costNote = '';
  if (!editing && unlockCount !== undefined) {
    const cost = unlockCost(unlockCount);
    costNote =
      cost === 0
        ? '最初に登録したキャラは、無料で解放されます（登録するとすぐ使えます）。'
        : `登録したあと、豆${cost.toLocaleString()}粒で解放すると使えます。`;
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog character-form" role="dialog" aria-modal="true" aria-labelledby="character-form-title">
        <h2 id="character-form-title" className="dialog-title">
          {editing ? 'キャラを変更' : 'キャラを登録'}
        </h2>

        {!loaded ? (
          <p className="card-note">読み込み中…</p>
        ) : (
          <>
            <label className="character-form-field">
              <span className="field-label">名前</span>
              <input
                className="input"
                type="text"
                value={name}
                maxLength={GAME_CONFIG.character.nameMaxLength}
                placeholder="キャラの名前"
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
              />
            </label>

            <ul className="character-slots">
              {CHARACTER_IMAGE_SLOTS.map((slot) => (
                <ImageSlot
                  key={slot.kind}
                  label={slot.label}
                  usage={slot.usage}
                  required={slot.required}
                  wide={slot.kind === 'resting' || slot.kind === 'arrival'}
                  postcard={slot.kind === 'resting'}
                  image={images[slot.kind]}
                  disabled={busy}
                  failed={imageError === slot.kind}
                  onPick={(file) => void handlePick(slot.kind, file)}
                  onClear={() => setImages((prev) => ({ ...prev, [slot.kind]: null }))}
                />
              ))}
            </ul>
            <p className="field-note">
              背景が透明なPNGで、正方形（512×512px くらい）がおすすめです（休憩中と到着ポーズは横長）。選んだ画像は小さくしてから保存します。
              入れていない画像のところには、飛行中の画像が出ます（休憩中の画像がないときの休憩の画面はカフェの絵、到着ポーズがないときのハガキは風景の絵です）。飛行中の画像は右向きがおすすめです（西へ飛ぶときは、左右を反対にして出します）。
            </p>

            <p className="character-notice">
              公式のゲームから抜き出した画像や、ほかの人が描いた絵を、その人に無断で使わないでください（東方Project
              二次創作ガイドライン）。画像はこのスマホの中だけに保存され、ほかの人には見えません。
            </p>

            {costNote && <p className="card-note">{costNote}</p>}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}

            <div className="character-form-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
                やめる
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={busy}>
                {editing ? '保存する' : '登録する'}
              </button>
            </div>
            {editing && (
              <button type="button" className="btn btn-danger btn-block" onClick={() => void handleDelete()} disabled={busy}>
                このキャラを削除
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface SlotProps {
  label: string;
  usage: string;
  required: boolean;
  /** 横長（3:2）の見本にするか（休憩中と到着ポーズの画像。休憩の画面・ハガキと同じ切り方で見せる） */
  wide: boolean;
  /** 見本を休憩のハガキの形で出すか（休憩中の画像。DESIGN.md §11.4） */
  postcard?: boolean;
  image: Blob | null;
  disabled: boolean;
  failed: boolean;
  onPick: (file: File | undefined) => void;
  onClear: () => void;
}

/** 画像1枚分：見本・選ぶボタン・外すボタン */
function ImageSlot({ label, usage, required, wide, postcard = false, image, disabled, failed, onPick, onClear }: SlotProps) {
  const url = useObjectUrl(image);
  // 休憩中の画像は、休憩の画面と同じハガキの形で見せる（画像を選んだあと）
  const asPostcard = postcard && url !== null;
  return (
    <li className={asPostcard ? 'character-slot is-postcard' : 'character-slot'}>
      {asPostcard ? (
        <RestPostcard className="is-preview" src={url} alt={`${label}の画像`} />
      ) : (
        <span className={`character-slot-preview${wide ? ' is-wide' : ''}`}>
          {url ? <img draggable={false} src={url} alt={`${label}の画像`} /> : <span className="character-slot-empty">なし</span>}
        </span>
      )}
      <span className="character-slot-body">
        <span className="character-slot-label">
          {label}
          {required && <span className="character-slot-required">必須</span>}
        </span>
        <span className="field-note">{usage}</span>
        {failed && <span className="field-error">画像を読み込めませんでした。PNG・JPEGなどの画像を選んでください。</span>}
        <span className="character-slot-actions">
          <label className={`btn btn-secondary btn-small${disabled ? ' is-disabled' : ''}`}>
            {image ? '選び直す' : '画像を選ぶ'}
            <input
              className="visually-hidden"
              type="file"
              accept="image/*"
              disabled={disabled}
              onChange={(e) => {
                onPick(e.target.files?.[0]);
                // 同じファイルをもう一度選んでも動くように、選んだものを消しておく
                e.target.value = '';
              }}
            />
          </label>
          {image && !required && (
            <button type="button" className="btn btn-text btn-small" onClick={onClear} disabled={disabled}>
              外す
            </button>
          )}
        </span>
      </span>
    </li>
  );
}
