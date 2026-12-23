// Everything that touches the phone itself. Each call is harmless in a normal browser.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { PushNotifications } from '@capacitor/push-notifications';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

/** Small bridge offered by our own Android activity: screen rotation and full screen for the table. */
const shell = (globalThis as any).Shell as { table(on: boolean): void; minimize(): void; speak?(text: string): void } | undefined;
export const isApp = Capacitor.isNativePlatform() || !!shell;
const plugins = Capacitor.isNativePlatform();
export const tableMode = (on: boolean) => shell?.table(on);
export const pushReady = plugins && import.meta.env.VITE_PUSH === '1';
export const buzz = () => { if (plugins) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); else navigator.vibrate?.(12); };

export async function setupPush(onToken: (t: string) => void, onOpen: (target: string) => void) {
  if (!pushReady) return;
  await PushNotifications.removeAllListeners();
  await PushNotifications.addListener('registration', t => onToken(t.value));
  await PushNotifications.addListener('registrationError', e => console.error('push', e));
  await PushNotifications.addListener('pushNotificationActionPerformed', a => onOpen(String(a.notification.data?.open ?? '')));
  for (const c of [{ id: 'messages', name: 'মেসেজ' }, { id: 'calls', name: 'কল' }, { id: 'games', name: 'খেলার ডাক' }])
    await PushNotifications.createChannel({ ...c, importance: c.id === 'calls' ? 5 : 4, visibility: 0, vibration: true });
  const p = await PushNotifications.requestPermissions();
  if (p.receive === 'granted') await PushNotifications.register();
}
export const clearNotices = () => { if (pushReady) PushNotifications.removeAllDeliveredNotifications().catch(() => {}); };
export function onVisible(cb: (on: boolean) => void) {
  if (plugins) App.addListener('appStateChange', s => cb(s.isActive));
  else document.addEventListener('visibilitychange', () => cb(!document.hidden));
}
export function onBack(cb: () => boolean) { if (plugins) App.addListener('backButton', () => { if (!cb()) App.minimizeApp(); }); else (globalThis as any).onShellBack = () => { if (!cb()) shell?.minimize(); }; }
export async function speak(text: string) {
  if (shell?.speak) return shell.speak(text);
  try { await TextToSpeech.stop(); await TextToSpeech.speak({ text, lang: 'bn-BD', rate: 1 }); } catch { /* no Bangla voice on this device */ }
}

// ---------- Small sounds, made on the spot ----------
let ac: AudioContext | null = null;
export const audio = () => (ac ??= new AudioContext());
export function tone(freqs: number[], len = 0.09, gain = 0.08) {
  try {
    const a = audio(); if (a.state === 'suspended') void a.resume();
    freqs.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * len;
      o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len * 1.6);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + len * 1.7);
    });
  } catch { /* sound is optional */ }
}
let ringer: ReturnType<typeof setInterval> | null = null;
export function ring(on: 'in' | 'out' | null) {
  if (ringer) clearInterval(ringer); ringer = null;
  if (!on) return;
  const go = () => { on === 'in' ? tone([660, 880, 660, 880], 0.16, 0.16) : tone([440, 440], 0.4, 0.04); if (on === 'in' && plugins) Haptics.vibrate({ duration: 400 }).catch(() => {}); };
  go(); ringer = setInterval(go, on === 'in' ? 1800 : 3000);
}
