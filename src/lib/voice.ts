import { call } from './posts';
import { auth } from './firebase';
import { t } from './i18n';

export const MAX_VOICE_SECONDS = 30;
const RATE = 8000; // 8 kHz mono 16-bit WAV: fine for speech, ~16 KB per second

/** Voice messages need a speech-to-text key on the server (GROQ_API_KEY free, or paid OpenAI), so they stay off until VITE_VOICE=1. */
export function voiceSupported() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return import.meta.env.VITE_VOICE === '1' && !!AC && !!navigator.mediaDevices?.getUserMedia;
}

export interface Recorder { stop: () => Promise<{ blob: Blob; seconds: number; info: string }>; cancel: () => void }

function wav(samples: Int16Array): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  new Int16Array(buf, 44).set(samples);
  return new Blob([buf], { type: 'audio/wav' });
}

/**
 * Records the microphone with the Web Audio API (the MediaRecorder of Safari sometimes returns empty files)
 * and produces a small 8 kHz mono WAV.
 */
export async function startRecording(): Promise<Recorder> {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  void ctx.resume(); // must start inside the tap that began the recording (iOS)
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { void ctx.close(); throw e; }
  // Never wait on resume(): on iOS it can stay pending and would block the recorder screen from appearing.
  void ctx.resume().catch(() => {});
  // Safari can leave the context suspended after the permission prompt; wait briefly for it to run.
  await Promise.race([ctx.resume().catch(() => {}), new Promise(r => window.setTimeout(r, 1500))]);
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  proc.onaudioprocess = e => { chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
  src.connect(proc); proc.connect(ctx.destination); // the node writes silence to its output, so nothing is played back
  const t0 = Date.now();
  const release = () => { try { proc.disconnect(); src.disconnect(); } catch { /* ignore */ } stream.getTracks().forEach(t => t.stop()); void ctx.close(); };
  return {
    stop: async () => {
      const inRate = ctx.sampleRate;
      const info = `${ctx.state}, ${chunks.length} chunks, ${stream.getAudioTracks()[0]?.readyState ?? 'no track'}`;
      release();
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const all = new Float32Array(total);
      let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      const ratio = inRate / RATE;
      const n = Math.floor(total / ratio);
      const out = new Int16Array(n);
      for (let i = 0; i < n; i++) { // average the samples that fall in each output step
        const a = Math.floor(i * ratio), b = Math.min(total, Math.floor((i + 1) * ratio));
        let sum = 0; for (let j = a; j < b; j++) sum += all[j];
        const x = Math.max(-1, Math.min(1, b > a ? sum / (b - a) : 0));
        out[i] = x < 0 ? x * 0x8000 : x * 0x7fff;
      }
      return { blob: wav(out), seconds: Math.round((Date.now() - t0) / 1000), info };
    },
    cancel: () => release(),
  };
}

const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error(t("Could not read the recording."))); r.readAsDataURL(b); });

/** The server transcribes and checks the voice message before storing it. */
export async function sendVoiceMessage(to: string, blob: Blob, seconds: number, info = '') {
  if (!auth.currentUser) throw new Error(t("Please sign in again."));
  if (seconds < 1) throw new Error(t("Recording too short."));
  if (blob.size < 2000) throw new Error(`The recording is empty (${blob.size} bytes${info ? `; ${info}` : ''}). Check microphone access and try again.`);
  const audio = await toDataUrl(blob);
  if (audio.length > 700_000) throw new Error(t("Voice message too long."));
  const d = (await call('/api/voice', { to, audio, dur: Math.min(seconds, MAX_VOICE_SECONDS) })) as { chatId?: string };
  return d.chatId as string;
}
