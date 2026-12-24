// ঝড় (Jhor): numbers and names that the phone, the server and the practice bots all share.
import { L, type Lang2 } from '../cards';

export type V3 = [number, number, number];
export type Mode = 'solo' | 'duo' | 'squad';
export type MapId = 'outpost' | 'bunker' | 'ruins';
export type GunId = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'rocket';
export type Throw = 'frag' | 'smoke';
export const NAME = L('ঝড়', 'Jhor');
export const HP = 200, MAX_PLAYERS = 20, HZ = 12;
export const TEAM: Record<Mode, number> = { solo: 1, duo: 2, squad: 4 };
export const MODES: Record<Mode, { name: Lang2; note: Lang2 }> = {
  solo: { name: L('সলো', 'Solo'), note: L('সবাই সবার বিপক্ষে', 'Everybody for himself') },
  duo: { name: L('ডুও', 'Duo'), note: L('২ জনের দল', 'Teams of 2') },
  squad: { name: L('স্কোয়াড', 'Squad'), note: L('৪ জনের দল', 'Teams of 4') },
};
export const MAPS: Record<MapId, { name: Lang2; note: Lang2 }> = {
  outpost: { name: L('সেনা ঘাঁটি', 'Military Outpost'), note: L('টাওয়ার, হ্যাঙ্গার আর কন্টেইনার', 'Towers, a hangar and containers') },
  bunker: { name: L('পাতাল বাংকার', 'Underground Bunker'), note: L('রিঅ্যাক্টর ঘিরে তিন তলা', 'Three levels around a reactor') },
  ruins: { name: L('জঙ্গলের ধ্বংসাবশেষ', 'Jungle Ruins'), note: L('পুরোনো মন্দির, গাছের মাচা আর সেতু', 'An old temple, treetops and bridges') },
};
export const MATCH_MS: Record<Mode, number> = { solo: 6 * 60_000, duo: 7 * 60_000, squad: 8 * 60_000 };

/** The way people move. Metres and seconds. Gravity is stronger than the real one, or jumps feel like on the moon. */
export const MOVE = {
  gravity: 21, walk: 5.1, sprint: 7.7, crouch: 2.5, ads: 3, ground: 58, air: 17, drag: 0.42, jump: 7.4,
  thrust: 35, lift: 8.6, fuel: 2.6 /* seconds of flight */, refill: 0.42, refillAir: 0.12, wait: 0.45,
  radius: 0.38, tall: 1.76, low: 1.18, step: 0.46, eye: 1.56, eyeLow: 0.98,
};
export interface Gun {
  name: Lang2; kind: Lang2; note: Lang2; dmg: number; head: number; rpm: number; auto: boolean; mag: number; spare: number; reload: number;
  spread: number; aim: number; /* degrees, from the hip and aiming */ kick: number; near: number; far: number; pellets: number; zoom: number; speed: number; /* how fast you run with it */ push: number;
}
export const GUNS: Record<GunId, Gun> = {
  pistol: { name: L('দোয়েল', 'Doyel'), kind: L('পিস্তল', 'Pistol'), note: L('হালকা, হাতে নিয়ে সবচেয়ে জোরে দৌড়', 'Light: you run fastest with it'), dmg: 27, head: 1.8, rpm: 330, auto: false, mag: 14, spare: 70, reload: 1.05, spread: 1.5, aim: 0.5, kick: 1.1, near: 16, far: 60, pellets: 1, zoom: 1.25, speed: 1.08, push: 0 },
  smg: { name: L('ভীমরুল', 'Bhimrul'), kind: L('এসএমজি', 'SMG'), note: L('উড়তে উড়তেও নিশানা ঠিক থাকে', 'Stays accurate while you fly'), dmg: 16, head: 1.5, rpm: 860, auto: true, mag: 34, spare: 136, reload: 1.45, spread: 2.1, aim: 1.2, kick: 0.62, near: 14, far: 50, pellets: 1, zoom: 1.25, speed: 1.02, push: 0 },
  rifle: { name: L('ডোরাকাটা', 'Dorakata'), kind: L('রাইফেল', 'Assault rifle'), note: L('সব দূরত্বে ভরসা, প্রথম গুলি নিখুঁত', 'Good at any range, the first shot is exact'), dmg: 25, head: 1.75, rpm: 570, auto: true, mag: 30, spare: 120, reload: 1.9, spread: 1.6, aim: 0.42, kick: 0.95, near: 34, far: 95, pellets: 1, zoom: 1.6, speed: 0.96, push: 0 },
  shotgun: { name: L('মহিষ', 'Mohish'), kind: L('শটগান', 'Shotgun'), note: L('কাছে ভয়ংকর, শত্রুকে ঠেলে ফেলে', 'Brutal up close, throws people back'), dmg: 15, head: 1.35, rpm: 74, auto: false, mag: 6, spare: 30, reload: 2.3, spread: 4.6, aim: 3.3, kick: 3.8, near: 8, far: 26, pellets: 9, zoom: 1.2, speed: 0.95, push: 1.25 },
  sniper: { name: L('বাজপাখি', 'Bajpakhi'), kind: L('স্নাইপার', 'Sniper rifle'), note: L('স্কোপে মাথায় লাগলে এক গুলিতেই শেষ', 'One shot to the head ends it'), dmg: 112, head: 2, rpm: 44, auto: false, mag: 5, spare: 20, reload: 2.7, spread: 5, aim: 0.02, kick: 5, near: 120, far: 240, pellets: 1, zoom: 4.4, speed: 0.9, push: 2 },
  rocket: { name: L('কালবৈশাখী', 'Kalboishakhi'), kind: L('রকেট লঞ্চার', 'Rocket launcher'), note: L('পায়ের নিচে মারলে নিজেও উড়বে', 'Fire at your feet and you fly too'), dmg: 150, head: 1, rpm: 52, auto: false, mag: 1, spare: 5, reload: 2.2, spread: 0.8, aim: 0.3, kick: 4.4, near: 200, far: 200, pellets: 1, zoom: 1.35, speed: 0.88, push: 13 },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
export const damageAt = (g: Gun, m: number) => g.dmg * (m <= g.near ? 1 : m >= g.far ? 0.4 : 1 - 0.6 * ((m - g.near) / (g.far - g.near)));

export const BLAST = { frag: { dmg: 165, r: 6.6, push: 12 }, rocket: { dmg: 150, r: 5.4, push: 13 }, mine: { dmg: 175, r: 5, push: 13 } };
export const FUSE = 2.3, SMOKE_S = 11, MINE_ARM = 1100, MINE_NEAR = 2.1, ROCKET_SPEED = 38, THROW_SPEED = 17;
/** What a match pays. A teammate who is out comes back for tokens. */
export const TOKENS = { kill: 150, crate: 100, perDamage: 0.5 };
export const REVIVE = { gun: 600, bare: 400 };
export const SCORE = { kill: 100, win: 300, revive: 60 };
export const BACK_MS = 3500, SAFE_MS = 3000, MAX_LIVES = 2;

export type LootKind = GunId | 'ammo' | Throw | 'mine' | 'token';
const WEIGHT: [LootKind, number][] = [['smg', 15], ['rifle', 15], ['shotgun', 12], ['sniper', 8], ['rocket', 5], ['ammo', 24], ['frag', 15], ['smoke', 8], ['mine', 10], ['token', 12]];
export const pickLoot = (r: number): LootKind => { let n = r * WEIGHT.reduce((a, [, w]) => a + w, 0); for (const [k, w] of WEIGHT) if ((n -= w) < 0) return k; return 'ammo'; };
export interface Loot { id: number; k: LootKind; p: V3 }

/** A small random generator, so that the same seed gives the same match everywhere. */
export function seeded(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Colours of the teams, or of the players when everybody fights alone. */
export const TINTS = ['#f5336b', '#2f9bff', '#ffb021', '#25c281', '#a65bff', '#ff7a2f', '#19c9c9', '#ff66c4', '#8bd12f', '#5c7cff', '#e8564a', '#3fd0ff', '#ffd84d', '#4ade80', '#c084fc', '#fb923c', '#2dd4bf', '#f472b6', '#bef264', '#93a4ff'];
export const EMOJI = ['😂', '🔥', '😎', '😭', '👏', '😡', '😱', '❤️', '👑', '🫡'];
/** Bits of a position message. */
export const F = { crouch: 1, jet: 2, air: 4, aim: 8, sprint: 16, reload: 32, robot: 64 };
