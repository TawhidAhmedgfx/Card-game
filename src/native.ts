// The few phone features our Android app offers to the page. Every call is harmless in a normal browser.
interface Shell {
  table(on: boolean): void; minimize(): void; speak(text: string, lang: string): void; buzz(ms: number): void; bars(color: string, light: boolean): void;
  signIn(server: string, token: string): void; signOut(): void; language(lang: string): void; background(on: boolean): void; isBackground(): boolean; battery(): void; batteryOk(): boolean;
  callAudio(on: boolean, speaker: boolean): void; takeOpen(): string; clearNotices(): void; version(): string; update(url: string, version: string): void; rotate(): void;
  share(text: string): void; refresh(server: string): void; restart(): void; ready(): void; /** which of our apps this is, since 3.9.2 */ app?(): 'plaxo' | 'dz'; /** only the Windows apps have these */ pc?(): boolean; quit?(): void; full?(): void; /** brings the window to the front */ show?(): void; /** opens Dead Zone when that app is on this PC */ zone?(target: string): boolean;
}
const shell = (globalThis as any).Shell as Shell | undefined;
export const isApp = !!shell;
export const isAndroid = /Android/.test(navigator.userAgent);
/** our own window on a PC, with mouse and keys (folder win/) */ export const isPc = !!shell?.pc?.();
/** the app that is only Dead Zone, on a PC or a phone. The Windows frames before 3.9.2 do not say it, they were nothing else */ export const onlyDz = !!shell && (shell.app ? shell.app() === 'dz' : isPc);
/** Plaxo hands an invitation over to the app Dead Zone. False: that app is not on this PC */ export const zonePc = (target: string) => isPc && !onlyDz && !!shell?.zone?.(target);
/** the same on a phone. Nothing happens when the app is not there, so look whether this one was left */ export const zonePhone = (target: string) => { location.href = `deadzone://open/${target}`; };
export const showPc = () => shell?.show?.();
export const quitPc = () => shell?.quit?.(), fullPc = () => shell?.full?.();
const safe = <T,>(f: () => T, d: T): T => { try { return shell ? f() : d; } catch (e) { console.error('shell', e); return d; } };

let vibrate = true;
export const setVibrate = (on: boolean) => { vibrate = on; };
export const buzz = (ms = 12) => { if (!vibrate) return; if (shell) safe(() => shell.buzz(ms), undefined); else navigator.vibrate?.(ms); };
export const tableMode = (on: boolean) => { safe(() => shell!.table(on), undefined); };
export const bars = (color: string, light: boolean) => { safe(() => shell!.bars(color, light), undefined); document.querySelector('meta[name=theme-color]')?.setAttribute('content', color); };
export const signInShell = (server: string, token: string) => { safe(() => shell!.signIn(server, token), undefined); };
export const signOutShell = () => { safe(() => shell!.signOut(), undefined); };
export const shellLang = (l: string) => { safe(() => shell!.language(l), undefined); };
export const background = (on: boolean) => { safe(() => shell!.background(on), undefined); };
export const isBackground = () => safe(() => shell!.isBackground(), false);
export const askBattery = () => { safe(() => shell!.battery(), undefined); };
export const batteryOk = () => safe(() => shell!.batteryOk(), true);
export const callAudio = (on: boolean, speaker = true) => { safe(() => shell!.callAudio(on, speaker), undefined); };
export const takeOpen = () => safe(() => shell!.takeOpen(), '');
export const clearNotices = () => { safe(() => shell!.clearNotices(), undefined); };
export const shareShell = (text: string) => safe(() => { shell!.share(text); return true; }, false);
/** Fetches the new version inside the app. Only when the Android part itself changed, Android installs it and asks once. */
export const startUpdate = (server: string) => safe(() => { shell!.refresh(server); return true; }, false);
/** Opens the version that was just fetched. */
export const restart = () => { if (!safe(() => { shell!.restart(); return true; }, false)) location.reload(); };
/** This version works. Without this word the app goes back to the one before. */
export const saidReady = () => { safe(() => shell!.ready(), undefined); };
export function onUpdate(cb: (state: string) => void) { (globalThis as any).onShellUpdate = cb; }
/** Turns the screen even when the phone's own auto-rotate is off. */
export async function rotate() {
  if (shell) return void safe(() => shell.rotate(), undefined);
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); await (screen.orientation as any).lock(screen.orientation.type.startsWith('portrait') ? 'landscape' : 'portrait'); } catch { /* this browser cannot */ }
}
export function onBack(cb: () => boolean) { (globalThis as any).onShellBack = () => { if (!cb()) safe(() => shell!.minimize(), undefined); }; }
export function onActive(cb: (on: boolean) => void) { (globalThis as any).onShellActive = cb; }
export function onOpen(cb: (target: string) => void) { (globalThis as any).onShellOpen = () => { const o = takeOpen(); if (o) cb(o); }; }
export function speak(text: string, lang: 'bn' | 'en') {
  if (shell) return void safe(() => shell.speak(text, lang), undefined);
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang === 'bn' ? 'bn-BD' : 'en-US'; speechSynthesis.speak(u); } catch { /* no voice here */ }
}

// ---------- Playing by hotspot ----------
interface LanShell { lanHost(json: string): string; lanWho(json: string): void; lanStop(): void; lanFind(on: boolean): void; lanJoin(ip: string, port: number): string; lanLeave(): void; lanIps(): string; lanUpdate(): void; netSettings(what: string): void }
const lan = shell as unknown as LanShell | undefined, asked = <T,>(f: (l: LanShell) => string): T | null => { try { return lan?.lanHost ? JSON.parse(f(lan)) as T : null; } catch (e) { console.error('lan', e); return null; } };
/** the Android part of the app is new enough for it */
export const canLan = () => !!lan?.lanHost;
export const lanHost = (x: { code: string; who: unknown }) => asked<{ port: number; secret: string; ips: string[] }>(l => l.lanHost(JSON.stringify(x)));
export const lanWho = (who: unknown) => { try { lan?.lanWho?.(JSON.stringify(who)); } catch { /* not there */ } };
export const lanStop = () => { try { lan?.lanStop?.(); } catch { /* not there */ } };
export const lanFind = (on: boolean) => { try { lan?.lanFind?.(on); } catch { /* not there */ } };
export const lanJoin = (ip: string, port: number) => asked<{ port: number; secret: string }>(l => l.lanJoin(ip, port));
export const lanLeave = () => { try { lan?.lanLeave?.(); } catch { /* not there */ } };
export const lanIps = () => asked<string[]>(l => l.lanIps()) ?? [];
export const lanUpdate = () => { try { lan?.lanUpdate?.(); } catch { /* not there */ } };
export const netSettings = (what: 'hotspot' | 'wifi') => { try { lan?.netSettings?.(what); } catch { /* not there */ } };
export type LanEvent = { t: 'in' | 'out' | 'want'; id: number; a: string } | { t: 'found'; ip: string; port: number; n: string; g: string; v: string; c: number; color: number; pic: string; id: string } | { t: 'net'; wifi: boolean; ips: string[] };
export function onLan(cb: (e: LanEvent) => void) { (globalThis as any).onShellLan = cb; }
