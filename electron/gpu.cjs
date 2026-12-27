// What the graphics card reports about itself, for the F3 display: load, temperature, power, clock and memory.
// NVIDIA cards are asked through nvidia-smi, which comes with their driver. AMD cards on Linux, the Steam Deck included, write the same
// things to files under /sys. Anything else has no answer that needs no extra driver or administrator rights, and gets none.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FIELDS = ['name', 'utilization.gpu', 'temperature.gpu', 'power.draw', 'clocks.gr', 'memory.used', 'memory.total'];

/** One line of nvidia-smi's table. Fields a card does not have come as "[N/A]" and are left out. */
function parseSmi(text) {
  const line = String(text).split(/\r?\n/).find((l) => l.trim()); if (!line) return null; const c = line.split(',').map((s) => s.trim()); if (c.length !== FIELDS.length || !c[0]) return null;
  const num = (s) => { const v = Number(s); return s !== '' && Number.isFinite(v) ? v : undefined; }, out = { name: c[0].replace(/^NVIDIA /, '') }; ['load', 'temp', 'power', 'clock', 'memUsed', 'memTotal'].forEach((k, i) => { const v = num(c[i + 1]); if (v !== undefined) out[k] = v; }); return out;
}

/** The busiest AMD card under /sys/class/drm. */
function readAmd(root = '/sys/class/drm') {
  const num = (f, by = 1) => { try { const v = Number(fs.readFileSync(f, 'utf8').trim()); return Number.isFinite(v) ? v / by : undefined; } catch { return undefined; } }; let best = null, cards = []; try { cards = fs.readdirSync(root).filter((n) => /^card\d+$/.test(n)); } catch { return null; }
  for (const n of cards) {
    const d = path.join(root, n, 'device'), load = num(path.join(d, 'gpu_busy_percent')); if (load === undefined) continue; let hw = ''; try { hw = path.join(d, 'hwmon', fs.readdirSync(path.join(d, 'hwmon'))[0]); } catch { /* no sensors */ }
    const r = { load, temp: hw && num(path.join(hw, 'temp1_input'), 1000), power: hw && (num(path.join(hw, 'power1_average'), 1e6) ?? num(path.join(hw, 'power1_input'), 1e6)), clock: hw && num(path.join(hw, 'freq1_input'), 1e6), memUsed: num(path.join(d, 'mem_info_vram_used'), 1048576), memTotal: num(path.join(d, 'mem_info_vram_total'), 1048576) };
    for (const k of Object.keys(r)) if (typeof r[k] !== 'number') delete r[k]; if (!best || r.load > best.load) best = r;
  }
  return best;
}

/** A function that answers with a reading or null. A tool that is missing is asked for once and then left alone. */
function createGpuMonitor({ platform = process.platform, env = process.env, run = execFile, amd = readAmd } = {}) {
  const tools = platform === 'win32' ? [path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe'), path.win32.join(env.ProgramFiles || 'C:\\Program Files', 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe')] : platform === 'linux' ? ['/usr/bin/nvidia-smi'] : [];
  let now = null, bad = 0;
  const smi = () => new Promise((done) => {
    if (!tools.length) { done(null); return; }
    run(tools[0], [`--query-gpu=${FIELDS.join(',')}`, '--format=csv,noheader,nounits'], { timeout: 3000, windowsHide: true, maxBuffer: 65536 }, (err, out) => { const r = err ? null : parseSmi(out); if (r) { bad = 0; done(r); } else if ((err && err.code === 'ENOENT') || ++bad > 3) { tools.shift(); bad = 0; smi().then(done); } else done(null); });
  });
  return () => (now ??= smi().then((r) => r ?? (platform === 'linux' ? amd() : null)).catch(() => null).finally(() => { now = null; }));
}
module.exports = { createGpuMonitor, parseSmi, readAmd };
