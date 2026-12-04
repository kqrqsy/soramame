import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { Sheet } from '../components/Sheet';
import { db } from '../db/db';
import { addPreset } from '../db/presetsRepo';
import { getLastCountdownMinutes, getLastStart } from '../db/settings';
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
  onClose: () => void;
  onStarted: () => void;
}

/**
 * 作業開始のシート（SPEC §3-2・DESIGN.md §4.2）：ホームの上に下からせり上がる。
 * モード・時間・タグ・一言メモを選んで「開始」。最初は前回の作業と同じモード・タグを選んでおく
 */
export function StartSheet({ onClose, onStarted }: Props) {
  const tags = useLiveQuery(() => db.tags.toArray(), []);
  const presets = useLiveQuery(() => db.countdownPresets.toArray(), []);
  // 読み込み中は undefined。まだないときは null
  const lastMinutes = useLiveQuery(async () => (await getLastCountdownMinutes()) ?? null, []);
  const lastStart = useLiveQuery(() => getLastStart(), []);

  return (
    <Sheet title="作業開始" onClose={onClose} className="start-sheet">
      {!tags || !presets || lastMinutes === undefined || lastStart === undefined ? (
        <p className="card-note">読み込み中…</p>
      ) : (
        <StartForm
          tags={visibleTags(tags)}
          presets={presets}
          initialMode={lastStart?.mode ?? 'stopwatch'}
          initialTagId={lastStart?.tagId ?? null}
          initialMinutes={initialCountdownMinutes(lastMinutes ?? undefined, presets)}
          onStarted={onStarted}
        />
      )}
    </Sheet>
  );
}

interface FormProps {
  tags: ReturnType<typeof visibleTags>;
  presets: Parameters<typeof sortedPresets>[0];
  initialMode: TimerMode;
  initialTagId: number | null;
  initialMinutes: number;
  onStarted: () => void;
}

function StartForm({ tags, presets, initialMode, initialTagId, initialMinutes, onStarted }: FormProps) {
  const shownPresets = sortedPresets(presets);
  const [mode, setMode] = useState<TimerMode>(initialMode);
  const [minutesText, setMinutesText] = useState(String(initialMinutes));
  // 「ほかの時間」を開いているか（前回の時間がプリセットにないときは、最初から開く）
  const [customOpen, setCustomOpen] = useState(!shownPresets.some((p) => p.minutes === initialMinutes));
  // 前回のタグが削除されていたら「タグなし」
  const [tagId, setTagId] = useState<number | null>(tags.some((t) => t.id === initialTagId) ? initialTagId : null);
  const [memoOpen, setMemoOpen] = useState(false);
  const [memo, setMemo] = useState('');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const parsed = parseMinutes(minutesText);
  const canSavePreset = parsed.ok && validateNewPreset(parsed.minutes, presets) === null;
  const canStart = !busy && (mode === 'stopwatch' || parsed.ok);

  async function handleStart() {
    if (!canStart) return;
    // iPhone で終了の音を鳴らせるよう、ボタンを押したこの時に音の準備をする
    prepareSound();
    setBusy(true);
    const tag = tags.find((t) => t.id === tagId) ?? null;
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
    <div className="start-form">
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

      {mode === 'countdown' && (
        <div className="field">
          <div className="field-label">時間</div>
          <div className="chip-row" role="radiogroup" aria-label="時間">
            {shownPresets.map((p) => {
              const selected = !customOpen && parsed.ok && parsed.minutes === p.minutes;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={selected ? 'chip is-selected' : 'chip'}
                  onClick={() => {
                    setMinutesText(String(p.minutes));
                    setCustomOpen(false);
                    setPresetNotice(null);
                  }}
                >
                  {p.minutes}分
                </button>
              );
            })}
            <button
              type="button"
              role="radio"
              aria-checked={customOpen}
              className={customOpen ? 'chip is-selected' : 'chip'}
              onClick={() => setCustomOpen(true)}
            >
              ほかの時間
            </button>
          </div>

          {customOpen && (
            <div className="start-custom">
              <div className="minutes-row">
                <input
                  id="minutes"
                  className="input minutes-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={`時間（${GAME_CONFIG.countdown.minMin}〜${GAME_CONFIG.countdown.maxMin}分）`}
                  value={minutesText}
                  onChange={(e) => {
                    setMinutesText(e.target.value);
                    setPresetNotice(null);
                  }}
                />
                <span className="minutes-unit">分</span>
                {canSavePreset && (
                  <button type="button" className="btn btn-text" onClick={handleSavePreset}>
                    プリセットに保存
                  </button>
                )}
              </div>
              {!parsed.ok && <p className="field-error">{MINUTES_ERROR_MESSAGES[parsed.error]}</p>}
              {presetNotice && <p className="field-note">{presetNotice}</p>}
            </div>
          )}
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
          {tags.map((tag) => (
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

      {memoOpen ? (
        <div className="field">
          <label className="field-label" htmlFor="memo">
            一言メモ
          </label>
          <input
            id="memo"
            className="input"
            type="text"
            maxLength={GAME_CONFIG.memoMaxLength}
            placeholder="例：英単語を50個おぼえる"
            value={memo}
            autoFocus
            onChange={(e) => setMemo(e.target.value)}
          />
          <p className="field-note align-right">
            {memo.length}/{GAME_CONFIG.memoMaxLength}
          </p>
        </div>
      ) : (
        <button type="button" className="btn btn-text" onClick={() => setMemoOpen(true)}>
          ＋ 一言メモ
        </button>
      )}

      <button type="button" className="btn btn-primary btn-large btn-block" onClick={handleStart} disabled={!canStart}>
        開始
      </button>
    </div>
  );
}
