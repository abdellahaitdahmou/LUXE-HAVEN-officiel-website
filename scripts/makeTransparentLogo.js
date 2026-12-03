const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const inputPath = path.join(__dirname, '..', 'public', 'brand', 'logo.png');
const outputPath = path.join(__dirname, '..', 'public', 'brand', 'logo-transparent.png');

const buf = fs.readFileSync(inputPath);

let pos = 8;
let width = 500;
let height = 500;
const idatChunks = [];

while (pos < buf.length) {
  const len = buf.readUInt32BE(pos);
  const type = buf.toString('ascii', pos + 4, pos + 8);
  const data = buf.slice(pos + 8, pos + 8 + len);
  if (type === 'IDAT') {
    idatChunks.push(data);
  }
  pos += 12 + len;
}

const compressed = Buffer.concat(idatChunks);
const raw = zlib.inflateSync(compressed);

const bytesPerRow = 1 + width * 4; // 1 filter byte + 4 bytes RGBA per pixel
const uncompressed = Buffer.from(raw);

// Process scanlines: set alpha based on luminance for near-black pixels
for (let y = 0; y < height; y++) {
  const rowStart = y * bytesPerRow;
  // skip filter byte at rowStart
  for (let x = 0; x < width; x++) {
    const pxOffset = rowStart + 1 + x * 4;
    const r = uncompressed[pxOffset];
    const g = uncompressed[pxOffset + 1];
    const b = uncompressed[pxOffset + 2];
    
    // Perceived luminance
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    
    if (lum < 12) {
      uncompressed[pxOffset + 3] = 0; // completely transparent
    } else if (lum < 40) {
      // smooth alpha transition for anti-aliasing
      uncompressed[pxOffset + 3] = Math.round(((lum - 12) / 28) * 255);
    }
  }
}

const newCompressed = zlib.deflateSync(uncompressed);

// Helper to write PNG chunk with CRC
function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  
  // calculate CRC32
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// CRC32 table
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    if (c & 1) c = 0xedb88320 ^ (c >>> 1);
    else c = c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const ihdrData = Buffer.alloc(13);
ihdrData.writeUInt32BE(width, 0);
ihdrData.writeUInt32BE(height, 4);
ihdrData[8] = 8; // 8 bit depth
ihdrData[9] = 6; // RGBA
ihdrData[10] = 0; // deflate
ihdrData[11] = 0; // filter
ihdrData[12] = 0; // interlace

const outBuf = Buffer.concat([
  pngSignature,
  makeChunk('IHDR', ihdrData),
  makeChunk('IDAT', newCompressed),
  makeChunk('IEND', Buffer.alloc(0))
]);

fs.writeFileSync(outputPath, outBuf);
console.log('Successfully created transparent logo:', outputPath, 'bytes:', outBuf.length);
