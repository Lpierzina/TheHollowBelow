export function packGlb(b: Buffer, reorder?: boolean): Promise<Buffer>;
export function packFolder(dir: string): Promise<{ was: number; now: number }>;
