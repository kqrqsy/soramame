import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { BackupSettings } from '../components/BackupSettings';
import { ColorPicker } from '../components/ColorPicker';
import { Icon } from '../components/Icon';
import { WORLD_SOURCES } from '../data/world';
import { db } from '../db/db';
import { addPreset, deletePreset, movePreset } from '../db/presetsRepo';
import { addTag, deleteTag, moveTag, renameTag, setTagColor } from '../db/tagsRepo';
import { MINUTES_ERROR_MESSAGES, parseMinutes, sortedPresets } from '../lib/presets';
import { safely } from '../lib/safely';
import { TAG_NAME_ERROR_MESSAGES, visibleTags, type Tag } from '../lib/tags';
import { GuideScreen } from './GuideScreen';

/** 設定画面：使い方、タグの管理、カウントダウンのプリセットの管理、バックアップ、東方Projectの二次創作であることの表示、データの出典（SPEC §3-12・§3.1・§9.3） */
export function SettingsScreen() {
  const [showGuide, setShowGuide] = useState(false);

  // 使い方を開いたとき・設定に戻ったときは、一番上から見せる（下までスクロールしたままにしない）
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [showGuide]);

  if (showGuide) return <GuideScreen onBack={() => setShowGuide(false)} />;

  return (
    <section className="screen settings">
      <h1 className="screen-title">設定</h1>
      <GuideEntry onOpen={() => setShowGuide(true)} />
      <TagSettings />
      <PresetSettings />
      <BackupSettings />
      <FanWorkNotice />
      <Credits />
    </section>
  );
}

// ---------------- 使い方（SPEC §3.1） ----------------

function GuideEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="card settings-section">
      <h2 className="section-title">使い方</h2>
      <p className="card-note">
        作業の記録・旅・豆・ガチャ・キャラ・おみやげ・段位などの決まりを、数字も入れて説明しています。
      </p>
      <button type="button" className="btn btn-secondary btn-block" onClick={onOpen}>
        使い方を見る
      </button>
    </section>
  );
}

// ---------------- 東方Projectの二次創作であること（SPEC §9.2・§9.3） ----------------

function FanWorkNotice() {
  return (
    <section className="card settings-section">
      <h2 className="section-title">東方Projectについて</h2>
      <p className="fan-work-notice">本アプリは東方Project（上海アリス幻樂団）の二次創作です。</p>
      <ul className="credit-list">
        <li>上海アリス幻樂団の公式の作品ではありません。</li>
        <li>
          キャラクターの画像はアプリに入っていません。自分のスマホから読み込んだ画像を、このスマホの中だけに保存して表示します。
        </li>
        <li>仮キャラ「そらまめ」（羽の生えたコーヒー豆）は、このアプリのオリジナルです。</li>
        <li>
          <a href="https://touhou-project.news/guideline/" target="_blank" rel="noreferrer">
            東方Project 二次創作ガイドライン
          </a>
        </li>
      </ul>
    </section>
  );
}

// ---------------- 出典（クレジット） ----------------

function Credits() {
  const { coordinates } = WORLD_SOURCES;
  return (
    <section className="card settings-section">
      <h2 className="section-title">出典（クレジット）</h2>
      <ul className="credit-list">
        <li>
          国名・首都名：
          <a href={WORLD_SOURCES.regionIndexUrl} target="_blank" rel="noreferrer">
            外務省ホームページ「国・地域」
          </a>
          の各国の基礎データ
        </li>
        <li>
          首都の座標：
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
            {coordinates.name}
          </a>
          （
          <a href={coordinates.licenseUrl} target="_blank" rel="noreferrer">
            {coordinates.license}
          </a>
          ）のデータを使用
        </li>
        <li>
          地図：
          <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
            Natural Earth
          </a>
          （パブリックドメイン）のデータを使用
        </li>
        <li>
          天気データ：
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo.com
          </a>
          （
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          ）
        </li>
        <li>おみやげの説明：おみやげごとの出典のページをもとに、短く書き直したもの（図鑑のおみやげを押すと、出典が出ます）</li>
      </ul>
    </section>
  );
}

// ---------------- タグ ----------------

function TagSettings() {
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(GAME_CONFIG.tag.colors[0]);
  const [addError, setAddError] = useState<string | null>(null);

  if (!tags) return null;
  const shown = visibleTags(tags);

  async function handleAdd() {
    await safely(async () => {
      const error = await addTag(newName, newColor);
      if (error) {
        setAddError(TAG_NAME_ERROR_MESSAGES[error]);
        return;
      }
      setNewName('');
      setAddError(null);
    });
  }

  return (
    <section className="card settings-section">
      <h2 className="section-title">タグ</h2>

      {shown.length === 0 && <p className="card-note">タグがありません。下から追加できます。</p>}

      <ul className="setting-list">
        {shown.map((tag, index) =>
          tag.id === editingId ? (
            <TagEditor key={tag.id} tag={tag} onDone={() => setEditingId(null)} />
          ) : (
            <li key={tag.id} className="setting-row">
              <span className="tag-dot" style={{ background: tag.color }} />
              <span className="setting-name">{tag.name}</span>
              <OrderButtons
                label={tag.name}
                canUp={index > 0}
                canDown={index < shown.length - 1}
                onMove={(dir) => safely(() => moveTag(tag.id!, dir))}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`${tag.name}を編集`}
                onClick={() => setEditingId(tag.id ?? null)}
              >
                <Icon name="edit" size={18} />
              </button>
            </li>
          ),
        )}
      </ul>

      <div className="add-form">
        <div className="field-label">新しいタグ</div>
        <input
          className="input"
          type="text"
          placeholder="タグ名"
          maxLength={GAME_CONFIG.tag.nameMaxLength}
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            setAddError(null);
          }}
        />
        <ColorPicker value={newColor} onChange={setNewColor} />
        {addError && <p className="field-error">{addError}</p>}
        <button type="button" className="btn btn-primary btn-block" onClick={handleAdd}>
          タグを追加
        </button>
      </div>
    </section>
  );
}

function TagEditor({ tag, onDone }: { tag: Tag; onDone: () => void }) {
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    await safely(async () => {
      const nameError = await renameTag(tag.id!, name);
      if (nameError) {
        setError(TAG_NAME_ERROR_MESSAGES[nameError]);
        return;
      }
      await setTagColor(tag.id!, color);
      onDone();
    });
  }

  async function handleDelete() {
    if (!window.confirm(`タグ「${tag.name}」を削除しますか？\n過去の記録には、名前が残ります。`)) return;
    await safely(async () => {
      await deleteTag(tag.id!);
      onDone();
    });
  }

  return (
    <li className="setting-row is-editing">
      <input
        className="input"
        type="text"
        aria-label="タグ名"
        maxLength={GAME_CONFIG.tag.nameMaxLength}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      <ColorPicker value={color} onChange={setColor} />
      {error && <p className="field-error">{error}</p>}
      <div className="button-row">
        <button type="button" className="btn btn-danger" onClick={handleDelete}>
          削除
        </button>
        <span className="spacer" />
        <button type="button" className="btn btn-secondary" onClick={onDone}>
          キャンセル
        </button>
        <button type="button" className="btn btn-primary" onClick={handleSave}>
          保存
        </button>
      </div>
    </li>
  );
}

// ---------------- カウントダウンのプリセット ----------------

function PresetSettings() {
  const presets = useLiveQuery(() => db.countdownPresets.toArray(), []);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!presets) return null;
  const shown = sortedPresets(presets);

  async function handleAdd() {
    const parsed = parseMinutes(text);
    if (!parsed.ok) {
      setError(MINUTES_ERROR_MESSAGES[parsed.error]);
      return;
    }
    await safely(async () => {
      const addError = await addPreset(parsed.minutes);
      if (addError) {
        setError(MINUTES_ERROR_MESSAGES[addError]);
        return;
      }
      setText('');
      setError(null);
    });
  }

  async function handleDelete(id: number, minutes: number) {
    if (!window.confirm(`プリセット「${minutes}分」を削除しますか？`)) return;
    await safely(() => deletePreset(id));
  }

  return (
    <section className="card settings-section">
      <h2 className="section-title">カウントダウンのプリセット</h2>

      {shown.length === 0 && <p className="card-note">プリセットがありません。下から追加できます。</p>}

      <ul className="setting-list">
        {shown.map((preset, index) => (
          <li key={preset.id} className="setting-row">
            <span className="setting-name">{preset.minutes}分</span>
            <OrderButtons
              label={`${preset.minutes}分`}
              canUp={index > 0}
              canDown={index < shown.length - 1}
              onMove={(dir) => safely(() => movePreset(preset.id!, dir))}
            />
            <button
              type="button"
              className="icon-btn is-danger"
              aria-label={`${preset.minutes}分を削除`}
              onClick={() => handleDelete(preset.id!, preset.minutes)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className="add-form">
        <div className="field-label">
          新しいプリセット（{GAME_CONFIG.countdown.minMin}〜{GAME_CONFIG.countdown.maxMin}分）
        </div>
        <div className="minutes-row">
          <input
            className="input minutes-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label="プリセットの時間（分）"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
          />
          <span className="minutes-unit">分</span>
          <button type="button" className="btn btn-primary" onClick={handleAdd}>
            追加
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
      </div>
    </section>
  );
}

// ---------------- 共通 ----------------

interface OrderButtonsProps {
  label: string;
  canUp: boolean;
  canDown: boolean;
  onMove: (direction: -1 | 1) => void;
}

/** 並べ替えの「上へ」「下へ」ボタン */
function OrderButtons({ label, canUp, canDown, onMove }: OrderButtonsProps) {
  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label={`${label}を上へ`}
        disabled={!canUp}
        onClick={() => onMove(-1)}
      >
        <Icon name="up" size={18} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={`${label}を下へ`}
        disabled={!canDown}
        onClick={() => onMove(1)}
      >
        <Icon name="down" size={18} />
      </button>
    </>
  );
}
