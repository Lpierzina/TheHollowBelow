/**
 * How long the graphics card itself works on a frame, from EXT_disjoint_timer_query_webgl2. Desktop Chromium, and with it the desktop
 * version, has it; other browsers may not. Answers arrive a few frames late, so several questions are under way at a time.
 */
interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
const WAITING = 5;

export class GpuTimer {
  private readonly ext: Ext | null; private readonly spare: WebGLQuery[] = []; private readonly asked: WebGLQuery[] = []; private open: WebGLQuery | null = null;
  constructor(private readonly gl: WebGL2RenderingContext) { this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null; }
  get available(): boolean { return this.ext !== null; }
  begin(): void { const { gl, ext } = this; if (!ext || this.open || this.asked.length >= WAITING) return; const q = this.spare.pop() ?? gl.createQuery(); if (!q) return; gl.beginQuery(ext.TIME_ELAPSED_EXT, q); this.open = q; }
  end(): void { if (!this.ext || !this.open) return; this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.asked.push(this.open); this.open = null; }
  /** Milliseconds of the newest finished frame, null while there is none. A disjoint event (the card changed its clock) spoils everything under way. */
  read(): number | null {
    const { gl, ext, asked } = this; if (!ext) return null; const spoilt = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean; let ms: number | null = null;
    while (asked.length && (spoilt || gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE))) { const q = asked.shift()!; if (!spoilt) ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6; this.spare.push(q); }
    return ms;
  }
}

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)" is a GeForce RTX 3070 to everybody else. */
export function cardName(raw: string): string {
  const inside = /^ANGLE \([^,]*, (.*?)(?:, [^,]*)?\)$/.exec(raw.trim());
  const s = (inside ? inside[1] : raw).replace(/^ANGLE Metal Renderer: /, '').replace(/\(0x[\da-f]+\)/gi, '').replace(/ (Direct3D|OpenGL|Vulkan)[ \d].*$/, '').replace(/ \([^()]*(LLVM|radeonsi|DRM)[^()]*\)/, '').replace(/\/PCIe.*$/, '').replace(/^Vulkan [\d.]+ \((.*)\)$/, '$1').replace(/^(NVIDIA|AMD) (?=GeForce|Radeon)/, '').replace(/\s+/g, ' ').trim();
  return s || 'unknown';
}
export function cardOf(gl: WebGL2RenderingContext): string { const x = gl.getExtension('WEBGL_debug_renderer_info'); return cardName(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')); }
