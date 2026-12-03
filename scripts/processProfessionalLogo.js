const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const srcPath = 'C:/Users/HP/.gemini/antigravity/brain/31b42d58-01d0-4de2-a264-7bb93adbf166/.user_uploaded/media_1794167454462_f729de93.png';
const brandDir = path.join(__dirname, '..', 'public', 'brand');
const publicDir = path.join(__dirname, '..', 'public');

if (!fs.existsSync(brandDir)) fs.mkdirSync(brandDir, { recursive: true });

// CRC32
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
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

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgbaBuffer) {
  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const scanlineLength = 1 + width * 4;
  const filtered = Buffer.alloc(height * scanlineLength);
  for (let y = 0; y < height; y++) {
    const srcOffset = y * width * 4;
    const destOffset = y * scanlineLength;
    filtered[destOffset] = 0; // Filter None
    rgbaBuffer.copy(filtered, destOffset + 1, srcOffset, srcOffset + width * 4);
  }

  const idatData = zlib.deflateSync(filtered, { level: 9 });

  return Buffer.concat([
    pngSignature,
    makeChunk('IHDR', ihdrData),
    makeChunk('IDAT', idatData),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

// 1. Read and properly unfilter the source PNG
const srcBuf = fs.readFileSync(srcPath);
let pos = 8;
let srcW = 500, srcH = 500, bitDepth = 8, colorType = 6;
const idatChunks = [];

while (pos < srcBuf.length) {
  const len = srcBuf.readUInt32BE(pos);
  const type = srcBuf.toString('ascii', pos + 4, pos + 8);
  const data = srcBuf.slice(pos + 8, pos + 8 + len);
  if (type === 'IHDR') {
    srcW = data.readUInt32BE(0);
    srcH = data.readUInt32BE(4);
    bitDepth = data[8];
    colorType = data[9];
  } else if (type === 'IDAT') {
    idatChunks.push(data);
  }
  pos += 12 + len;
}

const raw = zlib.inflateSync(Buffer.concat(idatChunks));
const bpp = colorType === 6 ? 4 : 3;
const rowBytes = srcW * bpp;
const stride = 1 + rowBytes;

const pixels = Buffer.alloc(srcW * srcH * 4);
const prevRow = Buffer.alloc(rowBytes);
const currRow = Buffer.alloc(rowBytes);

for (let y = 0; y < srcH; y++) {
  const filterType = raw[y * stride];
  const rowDataStart = y * stride + 1;

  for (let i = 0; i < rowBytes; i++) {
    const filt = raw[rowDataStart + i];
    const a = i >= bpp ? currRow[i - bpp] : 0;
    const b = y > 0 ? prevRow[i] : 0;
    const c = (y > 0 && i >= bpp) ? prevRow[i - bpp] : 0;

    let recon = 0;
    if (filterType === 0) recon = filt;
    else if (filterType === 1) recon = (filt + a) & 0xff;
    else if (filterType === 2) recon = (filt + b) & 0xff;
    else if (filterType === 3) recon = (filt + Math.floor((a + b) / 2)) & 0xff;
    else if (filterType === 4) recon = (filt + paethPredictor(a, b, c)) & 0xff;

    currRow[i] = recon;
  }

  for (let x = 0; x < srcW; x++) {
    const destIdx = (y * srcW + x) * 4;
    if (bpp === 4) {
      pixels[destIdx] = currRow[x * 4];
      pixels[destIdx + 1] = currRow[x * 4 + 1];
      pixels[destIdx + 2] = currRow[x * 4 + 2];
      pixels[destIdx + 3] = currRow[x * 4 + 3];
    } else {
      pixels[destIdx] = currRow[x * 3];
      pixels[destIdx + 1] = currRow[x * 3 + 1];
      pixels[destIdx + 2] = currRow[x * 3 + 2];
      pixels[destIdx + 3] = 255;
    }
  }
  currRow.copy(prevRow);
}

// Pure color-unmultiplied extraction helper (eliminates all black halos and JPEG speckles)
function extractGoldPixel(r, g, b, forLightBg = false) {
  const maxC = Math.max(r, g, b);
  const noiseFloor = 26; // Eliminates all JPEG compression speckles around text & emblem
  if (maxC <= noiseFloor) {
    return [0, 0, 0, 0];
  }

  // Smooth alpha from noiseFloor to 220
  let norm = (maxC - noiseFloor) / (215 - noiseFloor);
  norm = Math.max(0, Math.min(1, norm));
  // Smoothstep curve for crisp anti-aliased edges without halo
  const alpha = norm * norm * (3 - 2 * norm);

  // Recover pure un-multiplied gold hue (so edge pixels are bright gold, NEVER grey/brown)
  const scale = 255.0 / maxC;
  let pureR = Math.min(255, Math.round(r * scale));
  let pureG = Math.min(255, Math.round(g * scale));
  let pureB = Math.min(255, Math.round(b * scale));

  if (forLightBg) {
    // Slightly deepen the pale yellow highlights into rich metallic gold (#C99E32) so it pops with high contrast on white/ivory
    pureR = Math.min(255, Math.round(pureR * 0.84));
    pureG = Math.min(255, Math.round(pureG * 0.67));
    pureB = Math.min(255, Math.round(pureB * 0.25));
  }

  return [pureR, pureG, pureB, Math.round(alpha * 255)];
}

// Bilinear pixel sampling helper (premultiplied-aware for smooth scaling of transparent images)
function sampleBilinearRGBA(buf, w, h, fx, fy) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)));
  const x1 = Math.max(0, Math.min(w - 1, x0 + 1));
  const y1 = Math.max(0, Math.min(h - 1, y0 + 1));
  const dx = fx - x0;
  const dy = fy - y0;

  const w00 = (1 - dx) * (1 - dy);
  const w10 = dx * (1 - dy);
  const w01 = (1 - dx) * dy;
  const w11 = dx * dy;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  const a00 = buf[i00 + 3] / 255.0;
  const a10 = buf[i10 + 3] / 255.0;
  const a01 = buf[i01 + 3] / 255.0;
  const a11 = buf[i11 + 3] / 255.0;

  const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
  if (outA <= 0.001) return [0, 0, 0, 0];

  const outR = (buf[i00] * a00 * w00 + buf[i10] * a10 * w10 + buf[i01] * a01 * w01 + buf[i11] * a11 * w11) / outA;
  const outG = (buf[i00 + 1] * a00 * w00 + buf[i10 + 1] * a10 * w10 + buf[i01 + 1] * a01 * w01 + buf[i11 + 1] * a11 * w11) / outA;
  const outB = (buf[i00 + 2] * a00 * w00 + buf[i10 + 2] * a10 * w10 + buf[i01 + 2] * a01 * w01 + buf[i11 + 2] * a11 * w11) / outA;

  return [
    Math.min(255, Math.round(outR)),
    Math.min(255, Math.round(outG)),
    Math.min(255, Math.round(outB)),
    Math.min(255, Math.round(outA * 255))
  ];
}

// 2. Generate Stacked Logos (Full Logo: X: 83..415, Y: 88..351)
const pad = 12;
const cropX1 = 83 - pad;
const cropX2 = 415 + pad;
const cropY1 = 88 - pad;
const cropY2 = 351 + pad;
const cropW = cropX2 - cropX1 + 1;
const cropH = cropY2 - cropY1 + 1;

const transLogo = Buffer.alloc(cropW * cropH * 4);
const lightBgLogo = Buffer.alloc(cropW * cropH * 4);
const darkBgLogo = Buffer.alloc(cropW * cropH * 4);

for (let cy = 0; cy < cropH; cy++) {
  const sy = cropY1 + cy;
  for (let cx = 0; cx < cropW; cx++) {
    const sx = cropX1 + cx;
    const srcIdx = (sy * srcW + sx) * 4;
    const destIdx = (cy * cropW + cx) * 4;

    const r = pixels[srcIdx];
    const g = pixels[srcIdx + 1];
    const b = pixels[srcIdx + 2];

    // Dark bg logo (exact original on black)
    darkBgLogo[destIdx] = r;
    darkBgLogo[destIdx + 1] = g;
    darkBgLogo[destIdx + 2] = b;
    darkBgLogo[destIdx + 3] = 255;

    // Pure transparent gold
    const [tr, tg, tb, ta] = extractGoldPixel(r, g, b, false);
    transLogo[destIdx] = tr;
    transLogo[destIdx + 1] = tg;
    transLogo[destIdx + 2] = tb;
    transLogo[destIdx + 3] = ta;

    // Rich contrast transparent gold for light backgrounds
    const [lr, lg, lb, la] = extractGoldPixel(r, g, b, true);
    lightBgLogo[destIdx] = lr;
    lightBgLogo[destIdx + 1] = lg;
    lightBgLogo[destIdx + 2] = lb;
    lightBgLogo[destIdx + 3] = la;
  }
}

fs.writeFileSync(path.join(brandDir, 'logo-transparent.png'), encodePNG(cropW, cropH, lightBgLogo));
fs.writeFileSync(path.join(brandDir, 'logo-dark-transparent.png'), encodePNG(cropW, cropH, transLogo));
fs.writeFileSync(path.join(brandDir, 'logo-light-bg.png'), encodePNG(cropW, cropH, lightBgLogo));
fs.writeFileSync(path.join(brandDir, 'logo.png'), encodePNG(cropW, cropH, darkBgLogo));
fs.writeFileSync(path.join(brandDir, 'LUXE HAVEN.png'), encodePNG(cropW, cropH, lightBgLogo));

// 3. Extract Clean Transparent Emblem & Text for Horizontal Lockup
// Emblem: X: 148..354, Y: 86..296
const embX1 = 148, embX2 = 354, embY1 = 86, embY2 = 296;
const embW = embX2 - embX1 + 1;
const embH = embY2 - embY1 + 1;

const embLightBuf = Buffer.alloc(embW * embH * 4);
const embTransBuf = Buffer.alloc(embW * embH * 4);
for (let y = 0; y < embH; y++) {
  for (let x = 0; x < embW; x++) {
    const srcIdx = ((embY1 + y) * srcW + (embX1 + x)) * 4;
    const dstIdx = (y * embW + x) * 4;
    const [lr, lg, lb, la] = extractGoldPixel(pixels[srcIdx], pixels[srcIdx + 1], pixels[srcIdx + 2], true);
    embLightBuf[dstIdx] = lr;
    embLightBuf[dstIdx + 1] = lg;
    embLightBuf[dstIdx + 2] = lb;
    embLightBuf[dstIdx + 3] = la;

    const [tr, tg, tb, ta] = extractGoldPixel(pixels[srcIdx], pixels[srcIdx + 1], pixels[srcIdx + 2], false);
    embTransBuf[dstIdx] = tr;
    embTransBuf[dstIdx + 1] = tg;
    embTransBuf[dstIdx + 2] = tb;
    embTransBuf[dstIdx + 3] = ta;
  }
}
fs.writeFileSync(path.join(brandDir, 'emblem-transparent.png'), encodePNG(embW, embH, embTransBuf));

// Text: X: 82..416, Y: 311..352
const txtX1 = 82, txtX2 = 416, txtY1 = 311, txtY2 = 352;
const txtW = txtX2 - txtX1 + 1;
const txtH = txtY2 - txtY1 + 1;

const txtLightBuf = Buffer.alloc(txtW * txtH * 4);
for (let y = 0; y < txtH; y++) {
  for (let x = 0; x < txtW; x++) {
    const srcIdx = ((txtY1 + y) * srcW + (txtX1 + x)) * 4;
    const dstIdx = (y * txtW + x) * 4;
    const [lr, lg, lb, la] = extractGoldPixel(pixels[srcIdx], pixels[srcIdx + 1], pixels[srcIdx + 2], true);
    txtLightBuf[dstIdx] = lr;
    txtLightBuf[dstIdx + 1] = lg;
    txtLightBuf[dstIdx + 2] = lb;
    txtLightBuf[dstIdx + 3] = la;
  }
}

// Build Horizontal Lockup with Bilinear Interpolation (Height: 120px)
const horizH = 120;
const targetEmbH = 108;
const targetEmbW = Math.round(embW * (targetEmbH / embH));
const targetTxtH = 38;
const targetTxtW = Math.round(txtW * (targetTxtH / txtH));
const gap = 16;
const horizW = targetEmbW + gap + targetTxtW + 16;

const horizBuf = Buffer.alloc(horizW * horizH * 4);

// Draw smooth bilinear emblem on left
const embStartY = Math.round((horizH - targetEmbH) / 2);
for (let dy = 0; dy < targetEmbH; dy++) {
  const fy = (dy / (targetEmbH - 1)) * (embH - 1);
  for (let dx = 0; dx < targetEmbW; dx++) {
    const fx = (dx / (targetEmbW - 1)) * (embW - 1);
    const [r, g, b, a] = sampleBilinearRGBA(embLightBuf, embW, embH, fx, fy);
    const dstIdx = ((embStartY + dy) * horizW + (8 + dx)) * 4;
    horizBuf[dstIdx] = r;
    horizBuf[dstIdx + 1] = g;
    horizBuf[dstIdx + 2] = b;
    horizBuf[dstIdx + 3] = a;
  }
}

// Draw smooth bilinear text on right
const txtStartX = 8 + targetEmbW + gap;
const txtStartY = Math.round((horizH - targetTxtH) / 2) + 2;
for (let dy = 0; dy < targetTxtH; dy++) {
  const fy = (dy / (targetTxtH - 1)) * (txtH - 1);
  for (let dx = 0; dx < targetTxtW; dx++) {
    const fx = (dx / (targetTxtW - 1)) * (txtW - 1);
    const [r, g, b, a] = sampleBilinearRGBA(txtLightBuf, txtW, txtH, fx, fy);
    const dstIdx = ((txtStartY + dy) * horizW + (txtStartX + dx)) * 4;
    horizBuf[dstIdx] = r;
    horizBuf[dstIdx + 1] = g;
    horizBuf[dstIdx + 2] = b;
    horizBuf[dstIdx + 3] = a;
  }
}

fs.writeFileSync(path.join(brandDir, 'logo-horizontal-transparent.png'), encodePNG(horizW, horizH, horizBuf));

// Also generate dark-background horizontal lockup (bright champagne gold for dark footers/headers)
const txtDarkBuf = Buffer.alloc(txtW * txtH * 4);
for (let y = 0; y < txtH; y++) {
  for (let x = 0; x < txtW; x++) {
    const srcIdx = ((txtY1 + y) * srcW + (txtX1 + x)) * 4;
    const dstIdx = (y * txtW + x) * 4;
    const [tr, tg, tb, ta] = extractGoldPixel(pixels[srcIdx], pixels[srcIdx + 1], pixels[srcIdx + 2], false);
    txtDarkBuf[dstIdx] = tr;
    txtDarkBuf[dstIdx + 1] = tg;
    txtDarkBuf[dstIdx + 2] = tb;
    txtDarkBuf[dstIdx + 3] = ta;
  }
}

const horizDarkBuf = Buffer.alloc(horizW * horizH * 4);
for (let dy = 0; dy < targetEmbH; dy++) {
  const fy = (dy / (targetEmbH - 1)) * (embH - 1);
  for (let dx = 0; dx < targetEmbW; dx++) {
    const fx = (dx / (targetEmbW - 1)) * (embW - 1);
    const [r, g, b, a] = sampleBilinearRGBA(embTransBuf, embW, embH, fx, fy);
    const dstIdx = ((embStartY + dy) * horizW + (8 + dx)) * 4;
    horizDarkBuf[dstIdx] = r;
    horizDarkBuf[dstIdx + 1] = g;
    horizDarkBuf[dstIdx + 2] = b;
    horizDarkBuf[dstIdx + 3] = a;
  }
}
for (let dy = 0; dy < targetTxtH; dy++) {
  const fy = (dy / (targetTxtH - 1)) * (txtH - 1);
  for (let dx = 0; dx < targetTxtW; dx++) {
    const fx = (dx / (targetTxtW - 1)) * (txtW - 1);
    const [r, g, b, a] = sampleBilinearRGBA(txtDarkBuf, txtW, txtH, fx, fy);
    const dstIdx = ((txtStartY + dy) * horizW + (txtStartX + dx)) * 4;
    horizDarkBuf[dstIdx] = r;
    horizDarkBuf[dstIdx + 1] = g;
    horizDarkBuf[dstIdx + 2] = b;
    horizDarkBuf[dstIdx + 3] = a;
  }
}
fs.writeFileSync(path.join(brandDir, 'logo-horizontal-dark.png'), encodePNG(horizW, horizH, horizDarkBuf));

// 4. Generate Black Favicon Suite from exact unfiltered emblem
const embOrigCrop = Buffer.alloc(embW * embH * 4);
for (let y = 0; y < embH; y++) {
  for (let x = 0; x < embW; x++) {
    const srcIdx = ((embY1 + y) * srcW + (embX1 + x)) * 4;
    const dstIdx = (y * embW + x) * 4;
    embOrigCrop[dstIdx] = pixels[srcIdx];
    embOrigCrop[dstIdx + 1] = pixels[srcIdx + 1];
    embOrigCrop[dstIdx + 2] = pixels[srcIdx + 2];
    embOrigCrop[dstIdx + 3] = 255;
  }
}

function makeBlackFavicon(size) {
  const buf = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    buf[i * 4] = 0;
    buf[i * 4 + 1] = 0;
    buf[i * 4 + 2] = 0;
    buf[i * 4 + 3] = 255;
  }
  const margin = Math.round(size * 0.06);
  const drawSize = size - margin * 2;
  for (let dy = 0; dy < drawSize; dy++) {
    const fy = (dy / (drawSize - 1)) * (embH - 1);
    for (let dx = 0; dx < drawSize; dx++) {
      const fx = (dx / (drawSize - 1)) * (embW - 1);
      const [r, g, b, a] = sampleBilinearRGBA(embOrigCrop, embW, embH, fx, fy);
      const dstIdx = ((margin + dy) * size + (margin + dx)) * 4;
      buf[dstIdx] = r;
      buf[dstIdx + 1] = g;
      buf[dstIdx + 2] = b;
      buf[dstIdx + 3] = 255;
    }
  }
  return encodePNG(size, size, buf);
}

const fav32 = makeBlackFavicon(32);
const fav64 = makeBlackFavicon(64);
const fav128 = makeBlackFavicon(128);
const fav180 = makeBlackFavicon(180);
const fav192 = makeBlackFavicon(192);

fs.writeFileSync(path.join(publicDir, 'favicon-32x32.png'), fav32);
fs.writeFileSync(path.join(publicDir, 'favicon.png'), fav64);
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), fav180);
fs.writeFileSync(path.join(publicDir, 'android-chrome-192x192.png'), fav192);

function makeIcoFromPng(pngData) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const dir = Buffer.alloc(16);
  dir[0] = 64;
  dir[1] = 64;
  dir[2] = 0;
  dir[3] = 0;
  dir.writeUInt16LE(1, 4);
  dir.writeUInt16LE(32, 6);
  dir.writeUInt32LE(pngData.length, 8);
  dir.writeUInt32LE(22, 12);
  return Buffer.concat([header, dir, pngData]);
}
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), makeIcoFromPng(fav64));

// Wrap the exact 128x128 black-background emblem inside favicon.svg so browsers never show a synthetic vector
const b64Fav128 = fav128.toString('base64');
const exactSvgFavicon = `<svg width="128" height="128" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <rect width="128" height="128" rx="20" fill="#000000"/>
  <image href="data:image/png;base64,${b64Fav128}" x="0" y="0" width="128" height="128"/>
</svg>`;
fs.writeFileSync(path.join(publicDir, 'favicon.svg'), exactSvgFavicon);

console.log('Generated all exact logo variants and black favicons!');
