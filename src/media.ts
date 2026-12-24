import { t } from './i18n';
import { get, toast } from './store';

/** Where a picture or voice note can be loaded from. Ones still being sent live on this phone. */
export const fileUrl = (id: string) => (id.startsWith('blob:') ? id : `${get().server}/api/file/${id}`);

/** Opens a photo. A phone's gallery sometimes hands the file over a moment too late, so it is read again before giving up. */
export async function openPhoto(file: Blob): Promise<ImageBitmap> {
  for (const wait of [250, 700, 1500]) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { await new Promise(r => setTimeout(r, wait)); } }
  return createImageBitmap(new Blob([await file.arrayBuffer()], { type: file.type }), { imageOrientation: 'from-image' });
}

/** Makes a photo small enough to send: at most 1440 pixels and about 300 KB. */
export async function shrink(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const b = await openPhoto(file), k = Math.min(1, 1440 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); b.close();
  let blob: Blob | null = null; for (const q of [0.84, 0.74, 0.62, 0.48]) { blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', q)); if (blob && blob.size < 300_000) break; }
  if (!blob) throw new Error('no picture'); return { blob, w: c.width, h: c.height };
}

export interface Recording { stop(): Promise<{ blob: Blob; secs: number } | null>; cancel(): void; level(): number }
/** Starts a voice note. Null when the microphone is not allowed. */
export async function record(): Promise<Recording | null> {
  let stream: MediaStream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { toast(t('micSettings'), { bad: true }); return null; }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(x => MediaRecorder.isTypeSupported(x)), rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32_000 }), parts: Blob[] = [], from = Date.now();
  const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Uint8Array(256); an.fftSize = 256; ctx.createMediaStreamSource(stream).connect(an);
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; rec.start(250);
  const off = () => { stream.getTracks().forEach(x => x.stop()); void ctx.close(); };
  return {
    level: () => { an.getByteTimeDomainData(buf); return Math.min(1, buf.reduce((m, x) => Math.max(m, Math.abs(x - 128)), 0) / 70); },
    cancel: () => { rec.onstop = off; if (rec.state !== 'inactive') rec.stop(); },
    stop: () => new Promise(done => { const secs = (Date.now() - from) / 1000, end = () => { off(); done(secs < 0.8 || !parts.length ? null : { blob: new Blob(parts, { type: rec.mimeType }), secs: Math.max(1, Math.round(secs)) }); }; if (rec.state === 'inactive') return end(); rec.onstop = end; rec.stop(); }),
  };
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
