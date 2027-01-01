// সুন্দর বন জঙ্গল (Sundor Bon Jungle): every number of the hunting game. No drawing in here, so the tests can use it.
export type L2 = { bn: string; en: string };
const L = (bn: string, en: string): L2 => ({ bn, en });

// ---- animals ----
export type BeastId = 'deer' | 'bird' | 'boar' | 'lizard' | 'cobra' | 'panther' | 'croc' | 'bear' | 'tiger' | 'rhino' | 'elephant' | 'king';
export interface BeastDef {
  n: L2; file: string;
  /** metres from nose to tail; the model is brought to this length */ len: number;
  /** turn of the model so that it looks along +z */ turn: number;
  /** half width of the body, height of the back: what a bullet meets */ r: number; h: number;
  hp: number; dmg: number; walk: number; run: number; reach: number;
  /** ms between two bites */ cool: number;
  money: number;
  /** prey runs away, a hunter comes, a lurker stays near the water */ kind: 'prey' | 'hunter' | 'lurker';
  /** metres from which it notices people */ see: number;
  /** the bite goes on hurting for some seconds */ poison?: number;
  voice: string[]; hurt?: string[]; weight: 0 | 1 | 2;
}
export const BEASTS: Record<BeastId, BeastDef> = {
  deer: { n: L('হরিণ', 'Deer'), file: 'deer', len: 1.8, turn: 0, r: 0.3, h: 1.15, hp: 70, dmg: 0, walk: 1.2, run: 9, reach: 0, cool: 0, money: 120, kind: 'prey', see: 26, voice: ['deer'], weight: 1 },
  bird: { n: L('পাখি', 'Bird'), file: 'bird', len: 0.62, turn: 0, r: 0.28, h: 0.3, hp: 15, dmg: 0, walk: 5, run: 9, reach: 0, cool: 0, money: 80, kind: 'prey', see: 18, voice: ['bird'], weight: 0 },
  boar: { n: L('বুনো শূকর', 'Wild boar'), file: 'boar', len: 1.7, turn: 0, r: 0.34, h: 0.85, hp: 110, dmg: 12, walk: 1.3, run: 7, reach: 1.5, cool: 1500, money: 150, kind: 'hunter', see: 22, voice: ['boar'], weight: 1 },
  lizard: { n: L('গুইসাপ', 'Monitor lizard'), file: 'lizard', len: 2.4, turn: 0, r: 0.3, h: 0.5, hp: 90, dmg: 10, walk: 1.1, run: 4.4, reach: 1.6, cool: 1600, money: 130, kind: 'hunter', see: 18, voice: ['lizard'], weight: 1 },
  cobra: { n: L('গোখরা সাপ', 'Cobra'), file: 'cobra', len: 3.3, turn: -Math.PI / 2, r: 0.26, h: 0.7, hp: 60, dmg: 8, walk: 1.3, run: 3.2, reach: 1.9, cool: 2200, money: 170, kind: 'hunter', see: 14, poison: 5, voice: ['cobra'], weight: 0 },
  panther: { n: L('কালো চিতা', 'Black panther'), file: 'tiger', len: 2.5, turn: 0, r: 0.3, h: 0.95, hp: 160, dmg: 18, walk: 1.8, run: 9.5, reach: 1.9, cool: 1500, money: 260, kind: 'hunter', see: 34, voice: ['panther'], weight: 1 },
  croc: { n: L('কুমির', 'Crocodile'), file: 'croc', len: 4.4, turn: Math.PI, r: 0.45, h: 0.6, hp: 300, dmg: 30, walk: 1.5, run: 5, reach: 2.4, cool: 2200, money: 340, kind: 'lurker', see: 24, voice: ['croc'], weight: 2 },
  bear: { n: L('ভাল্লুক', 'Bear'), file: 'bear', len: 2.2, turn: 0, r: 0.5, h: 1.25, hp: 360, dmg: 26, walk: 1.6, run: 7.2, reach: 2, cool: 1700, money: 360, kind: 'hunter', see: 28, voice: ['bear'], weight: 2 },
  tiger: { n: L('রয়েল বেঙ্গল টাইগার', 'Royal Bengal tiger'), file: 'tiger', len: 3.2, turn: 0, r: 0.42, h: 1.15, hp: 340, dmg: 30, walk: 2, run: 9.5, reach: 2.2, cool: 1700, money: 480, kind: 'hunter', see: 38, voice: ['tiger'], weight: 2 },
  rhino: { n: L('গন্ডার', 'Rhino'), file: 'rhino', len: 3.8, turn: 0, r: 0.75, h: 1.6, hp: 780, dmg: 38, walk: 1.5, run: 8, reach: 2.6, cool: 2400, money: 620, kind: 'hunter', see: 26, voice: ['rhino'], weight: 2 },
  elephant: { n: L('বুনো হাতি', 'Wild elephant'), file: 'elephant', len: 6, turn: Math.PI, r: 1.15, h: 3, hp: 1300, dmg: 45, walk: 1.7, run: 6.4, reach: 3.6, cool: 2600, money: 900, kind: 'hunter', see: 30, voice: ['elephant'], weight: 2 },
  king: { n: L('মানুষখেকো বাঘ', 'The man-eater'), file: 'tiger', len: 4.6, turn: 0, r: 0.6, h: 1.65, hp: 2600, dmg: 42, walk: 2.4, run: 10.5, reach: 2.9, cool: 1500, money: 2500, kind: 'hunter', see: 80, voice: ['tiger'], weight: 2 },
};
export const BEAST_IDS = Object.keys(BEASTS) as BeastId[];
/** more people, stronger animals: their health grows by this for each one after the first */
export const toughness = (people: number) => 1 + 0.45 * (Math.max(1, people) - 1);

// ---- guns ----
export type GunId = 'ak' | 'm4' | 'mp' | 'shot' | 'sniper' | 'lmg' | 'p9';
export interface GunDef {
  n: L2; dmg: number; /** ms from shot to shot */ rate: number; mag: number; auto: boolean; reload: number;
  /** degrees from the hip, through the sight */ spread: [hip: number, aim: number];
  kick: number; pellets?: number; shells?: boolean; bolt?: boolean;
  /** how much nearer everything is through the sight */ zoom: number[];
  price: number; /** rounds in one box, and its price */ box: [n: number, price: number]; /** rounds one starts with beside the full magazine */ spare: number; most: number;
  /** metres with full damage, and where it is down to a third */ far: [number, number]; loud: number;
}
export const GUNS: Record<GunId, GunDef> = {
  ak: { n: L('AK-47', 'AK-47'), dmg: 34, rate: 110, mag: 30, auto: true, reload: 1900, spread: [1.5, 0.28], kick: 0.62, zoom: [1.5], price: 900, box: [90, 120], spare: 300, most: 450, far: [70, 200], loud: 70 },
  m4: { n: L('M4', 'M4'), dmg: 31, rate: 86, mag: 30, auto: true, reload: 1800, spread: [1.2, 0.22], kick: 0.46, zoom: [1.8], price: 1200, box: [90, 130], spare: 180, most: 450, far: [80, 220], loud: 65 },
  mp: { n: L('SMG-9', 'SMG-9'), dmg: 23, rate: 74, mag: 30, auto: true, reload: 1600, spread: [1.7, 0.5], kick: 0.32, zoom: [1.4], price: 600, box: [120, 100], spare: 240, most: 480, far: [35, 110], loud: 45 },
  shot: { n: L('শটগান', 'Shotgun'), dmg: 20, rate: 850, mag: 6, auto: false, reload: 480, spread: [3.6, 2.8], kick: 2.4, pellets: 9, shells: true, zoom: [1.25], price: 900, box: [18, 110], spare: 36, most: 90, far: [12, 42], loud: 75 },
  sniper: { n: L('স্নাইপার', 'Sniper'), dmg: 280, rate: 1500, mag: 5, auto: false, reload: 2600, spread: [4.5, 0.02], kick: 3.2, bolt: true, zoom: [4, 8], price: 1500, box: [15, 150], spare: 30, most: 60, far: [300, 600], loud: 110 },
  lmg: { n: L('LMG', 'LMG'), dmg: 35, rate: 92, mag: 75, auto: true, reload: 3800, spread: [2.1, 0.5], kick: 0.55, zoom: [1.5], price: 2400, box: [150, 220], spare: 225, most: 600, far: [75, 210], loud: 80 },
  p9: { n: L('পিস্তল', 'Pistol'), dmg: 24, rate: 150, mag: 15, auto: false, reload: 1200, spread: [1.3, 0.5], kick: 0.8, zoom: [1.35], price: 200, box: [60, 50], spare: 90, most: 180, far: [22, 80], loud: 45 },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
export const HEAD = 2.2, MONEY = 600, HP = 100;
export const WARES = { medkit: { n: L('ফার্স্ট এইড', 'First aid kit'), price: 150, most: 5, heal: 75, ms: 2200 }, vest: { n: L('ভেস্ট', 'Vest'), price: 400, armor: 100 } } as const;
export const START_KITS = 2;
/** damage at this distance */
export const hitFor = (g: GunId, d: number, head: boolean) => { const [a, b] = GUNS[g].far, k = d <= a ? 1 : d >= b ? 0.34 : 1 - 0.66 * (d - a) / (b - a); return GUNS[g].dmg * k * (head ? HEAD : 1); };

// ---- modes ----
export type ModeId = 'match' | 'trek';
export const MODES: Record<ModeId, { n: L2; d: L2; line: L2 }> = {
  match: { n: L('শিকার ম্যাচ', 'Hunt match'), line: L('রাউন্ডে রাউন্ডে আরও ভয়ংকর প্রাণী', 'A more dangerous animal every round'), d: L('১০ রাউন্ড। প্রতি রাউন্ডে নতুন প্রাণী, শেষে মানুষখেকো বাঘ। রাউন্ডের ফাঁকে টাকা দিয়ে গুলি আর বন্দুক কেনো।', '10 rounds, each with another animal, the man-eater at the end. Buy ammo and guns between the rounds.') },
  trek: { n: L('জঙ্গল অভিযান', 'Jungle expedition'), line: L('বিশাল জঙ্গলে ঘুরে ঘুরে শিকার', 'Roam the great jungle and hunt'), d: L('পুরো জঙ্গল খোলা। শিকারের তালিকা শেষ করো। সাবধান, হিংস্র প্রাণী যেকোনো সময় আক্রমণ করবে।', 'The whole jungle is open. Finish the list of animals. Careful: hunters attack at any time.') },
};
export type Size = 1 | 2 | 4;
export const SIZES: Record<Size, L2> = { 1: L('একা', 'Solo'), 2: L('দুইজন', 'Duo'), 4: L('স্কোয়াড', 'Squad') };
/** the animals of each round for one person; each further person adds `more` of the first kind */
export const ROUNDS: { l: [BeastId, number][]; more: number }[] = [
  { l: [['deer', 4], ['bird', 3]], more: 1 }, { l: [['boar', 5], ['deer', 2]], more: 2 }, { l: [['cobra', 4], ['lizard', 3]], more: 2 }, { l: [['panther', 4]], more: 2 }, { l: [['croc', 3], ['lizard', 3]], more: 1 },
  { l: [['bear', 3], ['boar', 3]], more: 1 }, { l: [['tiger', 3], ['panther', 2]], more: 1 }, { l: [['rhino', 2], ['cobra', 3]], more: 1 }, { l: [['elephant', 2], ['tiger', 2]], more: 1 }, { l: [['king', 1], ['panther', 3]], more: 0 },
];
/** ms. rage: so long after the round began the animals lose all patience: faster, harder, everywhere */
export const TIMES = { first: 20_000, shop: 25_000, rage: 100_000, pause: 3500, revive: 3500, back: 6000 };
/** how often everybody may be down before it is over */
export const LIVES = 2;
/** what has to be hunted on the expedition, one list after the other; then the man-eater comes */
export const LISTS: [BeastId, number][][] = [[['deer', 3], ['boar', 2], ['bird', 2]], [['lizard', 2], ['cobra', 2], ['croc', 1]], [['panther', 2], ['bear', 1], ['tiger', 1]], [['rhino', 1], ['elephant', 1]], [['king', 1]]];
export const LIST_PAY = [300, 500, 800, 1200, 0];
/** animals around the people at the same time on the expedition */
export const AROUND = { most: 13, near: 42, far: 95, lost: 135, /** ms between two ambushes */ ambush: [45_000, 80_000] as [number, number] };
export const isCode = (c: string) => /^\d{5}$/.test(c);
