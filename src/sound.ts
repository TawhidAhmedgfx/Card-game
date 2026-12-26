// Sound effects, cut and mixed from Tawhid's own collection, and original background music.
// A pack is one file with many short sounds: [u32 header length][{ name: [offset, size] }][mp3, mp3, ...]
const FILES = import.meta.glob<string>('./audio/*.{sfx,mp3}', { eager: true, query: '?url', import: 'default' });
let packed: Promise<{ at: Record<string, [number, number]>; data: ArrayBuffer; from: number }> | null = null;
const pack = () => (packed ??= fetch(FILES['./audio/app.sfx']).then(r => r.arrayBuffer()).then(data => { const n = new DataView(data).getUint32(0, true); return { at: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))), data, from: 4 + n }; }));
const bytes = async (n: string) => { const song = FILES[`./audio/${n}.mp3`]; if (song) return (await fetch(song)).arrayBuffer(); const p = await pack(), [o, l] = p.at[n]; return p.data.slice(p.from + o, p.from + o + l); };
const GROUP: Record<string, string[]> = { deal: ['deal1', 'deal2', 'deal3', 'deal4'], throw: ['throw1', 'throw2', 'throw3'], chip: ['chip1', 'chip2', 'chip3'] };
export type Sfx = 'riffle' | 'fan' | 'deal' | 'throw' | 'collect' | 'lift' | 'chip' | 'pot' | 'stack' | 'tap' | 'on' | 'off' | 'open' | 'good' | 'bad' | 'turn' | 'tick' | 'msg' | 'pop' | 'win' | 'lose';
export type Track = 'lounge' | 'deshi' | 'lofi';

let ac: AudioContext | null = null, ringing: 'in' | 'out' | null = null, sfxOn = true, sfxVol = 0.8, musicOn = true, musicVol = 0.35, track: Track = 'lounge', quiet = false, hidden = false;
const cache = new Map<string, Promise<AudioBuffer | null>>();
export const audio = () => (ac ??= engine());

// ---------- The engine and its keeper ----------
// Android may stop the engine at any moment: a phone call, an alarm, another app, other headphones. Nobody tells us, so we look twice a second and at every touch.
// What does not run again within a second and a half is thrown away and built anew, together with everything that was playing.
let touched = false, resting = false, off = 0, born = 0, tries = 0, clock = { t: -1, at: 0 }, watch: ReturnType<typeof setInterval> | undefined;
const parts = new Set<{ /** false: something in this part is broken */ fine: () => boolean; /** build it again on the new engine */ again: () => void }>();
export const soundPart = (p: { fine: () => boolean; again: () => void }) => { parts.add(p); };
function engine() { const c = new AudioContext(); born = performance.now(); off = 0; clock = { t: -1, at: born }; c.onstatechange = () => { if (c === ac) keepSound(); }; watch ??= setInterval(keepSound, 500); return c; }
export function keepSound() {
  const c = ac, now = performance.now(); if (!c || hidden || resting || document.hidden) { off = 0; clock.at = now; return; }
  if (c.state === 'running' && c.currentTime !== clock.t) { touched = true; clock = { t: c.currentTime, at: now }; off = 0; if (now - born > 5000) tries = 0; if (![...parts].every(p => p.fine())) newEngine(); return; }
  if (!touched) return;  // browsers wait for the first touch
  if (c.state === 'closed') return newEngine();
  off ||= c.state === 'running' ? clock.at : now;  // it may also say "running" while its clock stands still
  if (c.state !== 'running') void c.resume().catch(() => {});
  if (now - off > 1400 && now - born > 1400 * (1 + Math.min(tries, 8))) { tries++; newEngine(); }
}
/** also by hand, from the settings */
export function newEngine() {
  const old = ac; console.info('sound: new engine after', old?.state); ac = null; playing = null; ringer = null; if (old) { old.onstatechange = null; void old.close().catch(() => {}); }
  void audio().resume().catch(() => {}); for (const p of parts) p.again(); void playMusic(); if (ringing) ring(ringing);
}
/** we stop it ourselves while the app is in the background */
export const restSound = (on: boolean) => { resting = on; if (on) void ac?.suspend().catch(() => {}); else keepSound(); };

const load = (n: string) => {
  if (!cache.has(n)) cache.set(n, bytes(n).then(b => audio().decodeAudioData(b)).catch(e => { console.error('sound', n, e); cache.delete(n); return null; }));
  return cache.get(n)!;
};
/** Browsers only allow sound after the first touch. */
export function wakeSound() {
  addEventListener('pointerdown', () => keepSound(), { capture: true, passive: true });
  const go = () => { touched = true; void audio().resume(); for (const n of ['tap', 'throw1', 'throw2', 'throw3', 'riffle', 'fan', 'deal1', 'deal2', 'deal3', 'deal4', 'turn', 'collect', 'lift', 'chip1']) void load(n); void playMusic(); };
  addEventListener('pointerdown', go, { once: true, capture: true });
}
export function sfx(n: Sfx, vol = 1, rate = 1, delay = 0) {
  if (!sfxOn || hidden) return;
  const pool = GROUP[n], name = pool ? pool[Math.floor(Math.random() * pool.length)] : n;
  void load(name).then(b => {
    if (!b || !ac) return; if (ac.state !== 'running') return keepSound();
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = b; s.playbackRate.value = rate * (pool ? 0.94 + Math.random() * 0.12 : 1); g.gain.value = vol * sfxVol;
    s.connect(g).connect(ac.destination); s.start(ac.currentTime + delay);
  });
}

// ---------- Music ----------
let playing: { track: Track; src: AudioBufferSourceNode; gain: GainNode } | null = null, wanted = 0;
async function playMusic() {
  const go = musicOn && !quiet && !hidden && ac?.state !== 'closed' && !!ac, mine = ++wanted;
  if (!go || (playing && playing.track !== track)) stopMusic();
  if (!go) return;
  if (playing) { playing.gain.gain.setTargetAtTime(musicVol * 0.55, ac!.currentTime, 0.2); return; }
  const b = await load(track);
  if (!b || mine !== wanted || !ac) return;
  const src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = b; src.loop = true; gain.gain.value = 0; gain.gain.setTargetAtTime(musicVol * 0.55, ac.currentTime, 0.9);
  src.connect(gain).connect(ac.destination); src.start(); playing = { track, src, gain };
}
function stopMusic() { if (!playing || !ac) return; const p = playing; playing = null; p.gain.gain.setTargetAtTime(0, ac.currentTime, 0.25); p.src.stop(ac.currentTime + 1.2); }
export function tuneSound(p: { sfx: boolean; sfxVol: number; music: boolean; musicVol: number; track: Track }) { sfxOn = p.sfx; sfxVol = p.sfxVol; musicOn = p.music; musicVol = p.musicVol; track = p.track; void playMusic(); }
/** Music steps aside while people are talking. */
export function hush(on: boolean) { quiet = on || inMatch; void playMusic(); for (const f of talkers) f(); }
const talkers = new Set<() => void>(); /** somebody talks or calls: other music steps back */ export const talking = () => quietByVoice || !!ringing; export const onTalking = (f: () => void) => { talkers.add(f); };
/** No music while ঝড় is running: steps and shots tell where the others are. */
let inMatch = false;
export const matchHush = (on: boolean) => { inMatch = on; hush(quietByVoice); };
export const soundHidden = (on: boolean) => { hidden = on; void playMusic(); if (!on) keepSound(); };
export const musicState = () => (playing ? playing.track : null);

let ringer: { src: AudioBufferSourceNode } | null = null, ringId = 0;
export function ring(on: 'in' | 'out' | null) {
  const mine = ++ringId; ringing = on; ringer?.src.stop(); ringer = null; hush(!!on || quietByVoice);
  if (!on) return;
  void load('ring').then(b => {
    if (!b || mine !== ringId) return;
    void audio().resume(); const src = audio().createBufferSource(), g = audio().createGain();
    src.buffer = b; src.loop = true; g.gain.value = on === 'in' ? 0.9 : 0.18; src.connect(g).connect(audio().destination); src.start(); ringer = { src };
  });
}
let quietByVoice = false;
export const voiceHush = (on: boolean) => { quietByVoice = on; hush(on); };
