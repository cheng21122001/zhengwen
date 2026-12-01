/* make-icons.mjs — 图标：稿纸字行加一个朱红截止印。自带 PNG 编码，无依赖。
   用法：node tools/make-icons.mjs
*/

import zlib from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "icons");
mkdirSync(OUT, { recursive: true });

/* ---------- 画 ---------- */

// 稿纸：米色底，几行墨线当字行，右上一个朱红方块当截止印。
const BG = [244, 241, 234], INK = [35, 33, 29], RED = [168, 56, 42];

function render(size) {
  const W = size, H = size;
  const px = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { px[i*3] = BG[0]; px[i*3+1] = BG[1]; px[i*3+2] = BG[2]; }
  const paint = (x0, y0, x1, y1, col, a) => {
    for (let y = Math.floor(y0); y < Math.ceil(y1); y++) for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const cx = Math.max(0, Math.min(1, x + 1 - x0, x1 - x)), cy = Math.max(0, Math.min(1, y + 1 - y0, y1 - y));
      const k = cx * cy * a, i = (y * W + x) * 3;
      px[i] += (col[0]-px[i])*k; px[i+1] += (col[1]-px[i+1])*k; px[i+2] += (col[2]-px[i+2])*k;
    }
  };
  const s = size, h = s * 0.045;
  const rows = [[0.22, 0.30, 0.58], [0.22, 0.42, 0.78], [0.22, 0.54, 0.70], [0.22, 0.66, 0.78], [0.22, 0.78, 0.50]];
  for (const [x0, y, x1] of rows) paint(s*x0, s*y - h/2, s*x1, s*y + h/2, INK, 0.9);
  paint(s*0.64, s*0.16, s*0.80, s*0.32, RED, 1);
  const raw = Buffer.alloc(H * (1 + W * 4)); let o = 0;
  for (let y = 0; y < H; y++) { raw[o++] = 0; for (let x = 0; x < W; x++) { const i = (y*W+x)*3;
    raw[o++] = clamp(px[i]); raw[o++] = clamp(px[i+1]); raw[o++] = clamp(px[i+2]); raw[o++] = 255; } }
  return { raw, W, H };
}

const clamp = v => Math.max(0, Math.min(255, Math.round(v)));

/* ---------- PNG 编码 ---------- */

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function png(raw, W, H) {
  const sig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;    // bit depth
  ihdr[9] = 6;    // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

/* ---------- 输出 ---------- */

// 1024 是给 macOS .icns 用的（Retina 下的 512@2x），网页本身用不到
for (const [size, name] of [[512, "icon-512.png"], [192, "icon-192.png"], [180, "apple-touch-icon.png"]]) {
  const { raw, W, H } = render(size);
  writeFileSync(join(OUT, name), png(raw, W, H));
  console.log("wrote", name, size + "×" + size);
}
