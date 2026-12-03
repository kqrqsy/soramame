/**
 * カウントダウン終了の音（SPEC §4.1、§4.5）
 * 音声ファイルは使わず、ブラウザの機能（Web Audio）で音を作って鳴らす。
 * 音が鳴らせない環境でも、エラーでアプリを止めない。
 */
import { GAME_CONFIG } from '../config/gameConfig';

/** 音を鳴らし始めるまでの、わずかな待ち時間（秒） */
const START_DELAY_SEC = 0.05;
/** 音の立ち上がりの時間（秒）。急に鳴らすと「プツッ」と聞こえるのを防ぐ */
const ATTACK_SEC = 0.02;
/** 音を消すときの、ほぼ無音の大きさ */
const SILENT_GAIN = 0.001;

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  context ??= new AudioContextClass();
  if (context.state === 'suspended') void context.resume();
  return context;
}

/**
 * 音の準備をする。ボタンを押したときに呼ぶこと。
 * iPhone では、ユーザーが操作している間に準備しておかないと、あとから音を鳴らせないため。
 */
export function prepareSound(): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    // 無音を一瞬だけ鳴らして、音を出せる状態にしておく
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // 音が使えなくても、アプリはそのまま動かす
  }
}

/** 終了の音（ピロン♪を数回）を鳴らす */
export function playChime(): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const { chimeFrequenciesHz, chimeNoteSec, chimeVolume, chimeRepeat } = GAME_CONFIG.countdown;

    let t = ctx.currentTime + START_DELAY_SEC;
    for (let r = 0; r < chimeRepeat; r++) {
      for (const frequency of chimeFrequenciesHz) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(chimeVolume, t + ATTACK_SEC);
        gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, t + chimeNoteSec);
        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start(t);
        oscillator.stop(t + chimeNoteSec + ATTACK_SEC);
        t += chimeNoteSec;
      }
      // くり返しの間に、1音分の休みを入れる
      t += chimeNoteSec;
    }
  } catch {
    // 音が鳴らせなくても、アプリはそのまま動かす
  }
}
