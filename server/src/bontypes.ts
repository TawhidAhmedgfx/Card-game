export type { ModeId, Size } from '../../src/bon/rules'; import type { ModeId, Size } from '../../src/bon/rules';
export interface Room { code: string; slot: number; lead: number; size: Size; mode: ModeId; list: { slot: number; uid: string; name: string }[]; run: number }
