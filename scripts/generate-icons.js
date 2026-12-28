import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const tag = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([tag, data])));
  return Buffer.concat([size, tag, data, crc]);
}
function icon(size) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let color = [25, 28, 32, 255];
    if (u > .14 && u < .86 && v > .29 && v < .71) color = [255, 94, 52, 255];
    if (u > .16 && u < .84 && v > .31 && v < .69) {
      color = [41, 45, 50, 255];
      const col = (u - .19) / .065, row = (v - .35) / .078;
      if (row >= 0 && row < 3 && col >= 0 && col < 10 && col % 1 < .76 && row % 1 < .72)
        color = [255, 126, 78, 255];
      if (u > .32 && u < .68 && v > .59 && v < .64) color = [255, 126, 78, 255];
    }
    const i = y * (size * 4 + 1) + 1 + x * 4;
    pixels.set(color, i);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
mkdirSync('public', { recursive: true });
for (const size of [192, 512]) writeFileSync(`public/icon-${size}.png`, icon(size));
