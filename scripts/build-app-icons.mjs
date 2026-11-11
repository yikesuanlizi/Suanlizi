// 应用图标生成：把 apps/desktop/app-icon.svg 渲染成 electron-builder 与
// Windows 需要的全套尺寸（PNG 阶梯 + 多分辨率 ICO）。
// — English: render the design SVG into the full size set electron-builder
//   and Windows need (PNG ladder + multi-resolution ICO).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const here = import.meta.dirname;
const repoRoot = join(here, '..');
const buildDir = join(repoRoot, 'apps', 'desktop', 'build');
const srcSvg = join(repoRoot, 'apps', 'desktop', 'app-icon.svg');

const SIZES = [16, 24, 32, 48, 64, 128, 256, 1024];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
// 原有约定：icon-256.png 与 icon.png 同为 1024×1024。
// — English: the existing convention — icon-256.png and icon.png are both 1024.
const MASTER = 1024;

const raw = readFileSync(srcSvg, 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });

/** 把 SVG 以指定像素尺寸渲染成 RGBA 原始像素。 */
async function render(size) {
  const svg = raw.replace(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">`,
  );
  await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`, { waitUntil: 'load' });
  return await page.evaluate((n) => {
    const c = document.createElement('canvas');
    c.width = n; c.height = n;
    const ctx = c.getContext('2d');
    const xml = new XMLSerializer().serializeToString(document.querySelector('svg'));
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, n, n);
        ctx.drawImage(img, 0, 0, n, n);
        res(Array.from(ctx.getImageData(0, 0, n, n).data));
      };
      img.src = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
    });
  }, size);
}

/* ── PNG 编码（无外部依赖） ── */
function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n += 1) {
    c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const byte of buf) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(rgba, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // colour type RGBA
  const rawScan = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    rawScan[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size * 4; x += 1) {
      rawScan[y * (size * 4 + 1) + 1 + x] = rgba[y * size * 4 + x];
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rawScan, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ── ICO 封装（PNG 压缩条目，Windows Vista+ 原生支持） ── */
function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const dirs = [];
  const blobs = [];
  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0; dir[3] = 0;
    dir.writeUInt16LE(1, 4);   // colour planes
    dir.writeUInt16LE(32, 6);  // bits per pixel
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirs.push(dir);
    blobs.push(png);
    offset += png.length;
  }
  return Buffer.concat([header, ...dirs, ...blobs]);
}

const rendered = new Map();
for (const size of SIZES) {
  const rgba = await render(size);
  const png = encodePng(rgba, size);
  rendered.set(size, { rgba, png });
  if (size === MASTER) {
    writeFileSync(join(buildDir, 'icon.png'), png);
    writeFileSync(join(buildDir, 'icon-256.png'), png);
  } else {
    writeFileSync(join(buildDir, `icon-${size}.png`), png);
  }
  console.log(`  ${size === MASTER ? 'icon.png + icon-256.png' : `icon-${size}.png`}  ${size}x${size}  ${png.length} bytes`);
}

const ico = encodeIco(ICO_SIZES.map((size) => ({ size, png: rendered.get(size).png })));
writeFileSync(join(buildDir, 'icon.ico'), ico);
console.log(`  icon.ico  ${ICO_SIZES.join('/')}  ${ico.length} bytes`);

await browser.close();
console.log('[icons] 写入完成 →', buildDir);
