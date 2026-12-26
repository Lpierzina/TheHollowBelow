import type { Platform } from '../platform/platform.ts';
import { parseSave, SaveError, type SaveData } from '../sim/save.ts';
import type { SlotInfo } from '../ui/types.ts';

export const SLOTS = 4;
const key = (n: number): string => `slot${n}`, backup = (n: number): string => `slot${n}.bak`;
/** Save slots on top of the platform's storage. Each write keeps the previous good save as a fallback. */
export class SaveSlots {
  private readonly p: Platform; list: SlotInfo[] = []; private readonly raw = new Map<number, string>();
  constructor(p: Platform) { this.p = p; }
  async refresh(): Promise<void> { this.list = await Promise.all(Array.from({ length: SLOTS }, (_, i) => this.readSlot(i + 1))); }
  private async readSlot(slot: number): Promise<SlotInfo> {
    let error: string | undefined; for (const k of [key(slot), backup(slot)]) { const t = await this.p.storage.read(k).catch(() => null); if (!t) continue; try { const data = parseSave(t); if (k === key(slot)) this.raw.set(slot, t); return { slot, data }; } catch (e) { error ??= e instanceof SaveError ? e.message : 'This save is damaged and cannot be read.'; } } return { slot, data: null, error };
  }
  get(slot: number): SaveData | null { return this.list.find((s) => s.slot === slot)?.data ?? null; }
  async write(slot: number, d: SaveData): Promise<void> {
    const t = JSON.stringify(d); parseSave(t); const old = this.raw.get(slot); if (old) await this.p.storage.write(backup(slot), old).catch(() => {}); await this.p.storage.write(key(slot), t); this.raw.set(slot, t); const i = this.list.findIndex((s) => s.slot === slot); if (i >= 0) this.list[i] = { slot, data: d }; void this.p.cloud.sync().catch(() => {});
  }
  async remove(slot: number): Promise<void> { await this.p.storage.remove(key(slot)); await this.p.storage.remove(backup(slot)); this.raw.delete(slot); const i = this.list.findIndex((s) => s.slot === slot); if (i >= 0) this.list[i] = { slot, data: null }; }
  latest(): SlotInfo | null { let b: SlotInfo | null = null; for (const s of this.list) if (s.data && (!b || s.data.savedAt > b.data!.savedAt)) b = s; return b; }
}
