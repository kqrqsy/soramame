import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { db } from '../db/db';
import { addPreset } from '../db/presetsRepo';
import { getLastCountdownMinutes } from '../db/settings';
import {
  initialCountdownMinutes,
  MINUTES_ERROR_MESSAGES,
  parseMinutes,
  sortedPresets,
  validateNewPreset,
} from '../lib/presets';
import { safely } from '../lib/safely';
import type { TimerMode } from '../lib/session';
import { prepareSound } from '../lib/sound';
import { visibleTags } from '../lib/tags';
import { useTimerStore } from '../store/timerStore';

interface Props {
  onCancel: () => void;
  onStarted: () => void;
}

/** 作業開始画面：モード・時間・タグ・一言メモを選ぶ（SPEC §3-2） */
export function StartScreen({ onCancel, onStarted }: Props) {
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const presets = useLiveQuery(() => db.countdownPresets.toArray(), []);
  // 読み込み中は undefined、前回の時間がないときは null
  const lastMinutes = useLiveQuery(async () => (await getLastCountdownMinutes()) ?? null, []);

  const [mode, setMode] = useState<TimerMode>('stopwatch');
  const [minutesText, setMinutesText] = useState<string | null>(null);
  const [tagId, setTagId] = useState<number | null>(null);
  const [memo, setMemo] = useState('');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!tags || !presets || lastMinutes === undefined) {
    return <section className="screen">読み込み中…</section>;
  }

  const shownTags = visibleTags(tags);
  const shownPresets = sortedPresets(presets);
  // 時間の欄は、まだ触っていなければ「前回使った時間」を出す
  const text = minutesText ?? String(initialCountdownMinutes(lastMinutes ?? undefined, presets));
  const parsed = parseMinutes(text);
  const canSavePreset = parsed.ok && validateNewPreset(parsed.minutes, presets) === null;
  const canStart = !busy && (mode === 'stopwatch' || parsed.ok);

  async function handleStart() {
    if (!canStart) return;
    // iPhone で終了の音を鳴らせるよう、ボタンを押したこの時に音の準備をする
    prepareSound();
    setBusy(true);
    const tag = shownTags.find((t) => t.id === tagId) ?? null;
    await safely(async () => {
      await useTimerStore.getState().start({
        mode,
        plannedSec: mode === 'countdown' && parsed.ok ? parsed.minutes * 60 : null,
        tagId: tag?.id ?? null,
        tagNameSnapshot: tag?.name ?? null,
        memo: memo.trim(),
      });
      onStarted();
    });
    setBusy(false);
  }

  async function handleSavePreset() {
    if (!parsed.ok) return;
    const minutes = parsed.minutes;
    await safely(async () => {
      const error = await addPreset(minutes);
      setPresetNotice(error ? MINUTES_ERROR_MESSAGES[error] : `${minutes}分をプリセットに保存しました`);
    });
  }

  return (
    <section className="screen start">
      <h1 className="screen-title">作業開始</h1>

      <div className="field">
        <div className="field-label">モード</div>
        <div className="segmented" role="radiogroup" aria-label="モード">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'stopwatch'}
            className={mode === 'stopwatch' ? 'segment is-selected' : 'segment'}
            onClick={() => setMode('stopwatch')}
          >
            計時
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'countdown'}
            className={mode === 'countdown' ? 'segment is-selected' : 'segment'}
            onClick={() => setMode('countdown')}
          >
            カウントダウン
          </button>
        </div>
        <p className="field-note">
          {mode === 'stopwatch' ? '時間の制限なし。好きなときに終了できます。' : '0になったら終了し、音でお知らせします。'}
        </p>
      </div>

      {mode === 'countdown' && (
        <div className="field">
          <label className="field-label" htmlFor="minutes">
            時間（{GAME_CONFIG.countdown.minMin}〜{GAME_CONFIG.countdown.maxMin}分）
          </label>
          <div className="minutes-row">
            <input
              id="minutes"
              className="input minutes-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={text}
              onChange={(e) => {
                setMinutesText(e.target.value);
                setPresetNotice(null);
              }}
            />
            <span className="minutes-unit">分</span>
          </div>
          {!parsed.ok && <p className="field-error">{MINUTES_ERROR_MESSAGES[parsed.error]}</p>}

          {shownPresets.length > 0 && (
            <div className="chip-row" aria-label="プリセット">
              {shownPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={parsed.ok && parsed.minutes === p.minutes ? 'chip is-selected' : 'chip'}
                  onClick={() => {
                    setMinutesText(String(p.minutes));
                    setPresetNotice(null);
                  }}
                >
                  {p.minutes}分
                </button>
              ))}
            </div>
          )}
          {canSavePreset && (
            <button type="button" className="btn btn-text" onClick={handleSavePreset}>
              ＋ この時間をプリセットに保存
            </button>
          )}
          {presetNotice && <p className="field-note">{presetNotice}</p>}
        </div>
      )}

      <div className="field">
        <div className="field-label">タグ</div>
        <div className="chip-row" role="radiogroup" aria-label="タグ">
          <button
            type="button"
            role="radio"
            aria-checked={tagId === null}
            className={tagId === null ? 'chip is-selected' : 'chip'}
            onClick={() => setTagId(null)}
          >
            タグなし
          </button>
          {shownTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              role="radio"
              aria-checked={tagId === tag.id}
              className={tagId === tag.id ? 'chip is-selected' : 'chip'}
              onClick={() => setTagId(tag.id ?? null)}
            >
              <span className="tag-dot" style={{ background: tag.color }} />
              {tag.name}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="memo">
          一言メモ（なくてもOK）
        </label>
        <input
          id="memo"
          className="input"
          type="text"
          maxLength={GAME_CONFIG.memoMaxLength}
          placeholder="例：英単語を50個おぼえる"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
        <p className="field-note align-right">
          {memo.length}/{GAME_CONFIG.memoMaxLength}
        </p>
      </div>

      <div className="button-row">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          戻る
        </button>
        <button type="button" className="btn btn-primary btn-grow" onClick={handleStart} disabled={!canStart}>
          開始
        </button>
      </div>
    </section>
  );
}
