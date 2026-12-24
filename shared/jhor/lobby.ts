// Rooms of ঝড় before and after a match, as phones and server talk about them. Codes have five digits, those of card tables four.
import type { MapId, Mode } from './data';
export interface FightInfo { id: string; code: string; host: string; mode: Mode; map: MapId; open: boolean; status: 'lobby' | 'playing'; uids: string[] } // code is empty for those who may not hand it out
export interface FightView extends FightInfo { players: { uid: string; team: number }[]; arena: string | null /* where my running match is */; since: number }
export const isFightCode = (c: string) => /^\d{5}$/.test(c);
export type FightDo =
  | { t: 'fight'; do: 'make'; mode: Mode; map: MapId; open: boolean } | { t: 'fight'; do: 'join'; code: string } | { t: 'fight'; do: 'leave' }
  | { t: 'fight'; do: 'set'; mode?: Mode; map?: MapId; open?: boolean } | { t: 'fight'; do: 'team'; team: number } | { t: 'fight'; do: 'start' } | { t: 'fight'; do: 'kick'; uid: string }
  | { t: 'fight'; do: 'share'; convs: string[] } | { t: 'fight'; do: 'invite'; uid: string } | { t: 'fight'; do: 'close'; id: string };
