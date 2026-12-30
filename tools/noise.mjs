// How far a light file is from a reference, and how small it gets. Usage: node noise.mjs file.bin [reference.bin]
import fs from "node:fs";
import zlib from "node:zlib";

const MAP = 384 * 256;
function read(path) {
  const raw = fs.readFileSync(path);
  if (raw.readUInt32LE(0) !== 0x34594144) throw new Error("not a light file");
  const spots = raw.readUInt32LE(4), suns = raw.readUInt32LE(8), parts = 2 + suns, light = [];
  const scales = 16 + 4 * suns;
  let at = scales + 4 * parts;
  for (let k = 0; k < parts; k++) {
    const scale = raw.readFloatLE(scales + 4 * k), v = new Float32Array(spots * 3);
    const g = new Uint8Array(spots);
    // Green first, then how red and blue differ from it, in steps of two.
    for (const c of [1, 0, 2]) for (let i = 0, q = 0; i < spots; i++) {
      q = (q + raw[at++]) & 255;
      if (c === 1) g[i] = q;
      const level = c === 1 ? q : Math.min(255, Math.max(0, g[i] + 2 * (q < 128 ? q : q - 256)));
      v[c * spots + i] = (level / 255) ** 2 * scale;
    }
    light.push(v);
  }
  return { raw, spots, parts, light };
}
const a = read(process.argv[2]);
console.log(process.argv[2], a.raw.length, "bytes, gzip", zlib.gzipSync(a.raw, { level: 9 }).length, "brotli", zlib.brotliCompressSync(a.raw).length);
if (process.argv[3]) {
  const b = read(process.argv[3]);
  for (const [name, from, to] of [["map", 0, MAP], ["vertices", MAP, a.spots]]) {
    const rms = [], bias = [];
    for (let k = 0; k < a.parts; k++) {
      let d = 0, x = 0, y = 0;
      for (let c = 0; c < 3; c++) for (let i = from; i < to; i++) { const p = a.light[k][c * a.spots + i], q = b.light[k][c * a.spots + i]; d += (p - q) ** 2; x += p; y += q; }
      const n = 3 * (to - from);
      rms.push(((100 * Math.sqrt(d / n)) / (y / n)).toFixed(1)); bias.push((100 * (x / y - 1)).toFixed(2));
    }
    console.log(`  ${name}: noise % for sky, ground, suns: ${rms.join(" ")}; average off by %: ${bias.join(" ")}`);
  }
}
