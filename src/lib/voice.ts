import { call } from './posts';
import { auth } from './firebase';

export const MAX_VOICE_SECONDS = 60;

/** Voice messages need paid transcription (OpenAI credit) for moderation, so they stay off until VITE_VOICE=1 is set in Vercel. */
export function voiceSupported() {
  return import.meta.env.VITE_VOICE === '1' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export interface Recorder { stop: () => Promise<{ blob: Blob; seconds: number }>; cancel: () => void }

/** Starts recording the microphone (low bitrate so a minute stays small). */
export async function startRecording(): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent) || /iPhone|iPad/.test(navigator.userAgent);
  // Safari writes the most reliable files as MP4/AAC; other browsers as WebM/Opus.
  const types = safari ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  const type = types.find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
  const chunks: Blob[] = [];
  const t0 = Date.now();
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.start(1000);
  const release = () => stream.getTracks().forEach(t => t.stop());
  return {
    stop: () => new Promise(resolve => {
      rec.onstop = () => { release(); setTimeout(() => resolve({ blob: new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] }), seconds: Math.round((Date.now() - t0) / 1000) }), 150); };
      if (rec.state !== 'inactive') { try { rec.requestData(); } catch { /* ignore */ } rec.stop(); } else rec.onstop?.(new Event('stop'));
    }),
    cancel: () => { rec.onstop = null; if (rec.state !== 'inactive') rec.stop(); release(); },
  };
}

const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Could not read the recording.')); r.readAsDataURL(b); });

/** The server transcribes and checks the voice message before storing it. */
export async function sendVoiceMessage(to: string, blob: Blob, seconds: number) {
  if (!auth.currentUser) throw new Error('Please sign in again.');
  if (seconds < 1) throw new Error('Recording too short.');
  if (blob.size < 200) throw new Error(`The recording is empty (${blob.size} bytes, ${blob.type || 'no type'}). Check microphone access and try again.`);
  const audio = await toDataUrl(blob);
  if (audio.length > 380_000) throw new Error('Voice message too long.');
  const d = (await call('/api/voice', { to, audio, dur: Math.min(seconds, MAX_VOICE_SECONDS) })) as { chatId?: string };
  return d.chatId as string;
}
