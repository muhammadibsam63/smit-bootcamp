// Generates the SMIT BOOTCAMP PWA/browser icons from the approved logo mark.
// Usage: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdir } from "fs/promises";
import path from "path";

const svg = (size, padding, opts = {}) => {
  const s = size;
  const p = padding;
  const inner = s - p * 2;
  const scale = inner / 40;
  const maskable = !!opts.maskable;
  const transparent = !!opts.transparent;
  const rx = maskable ? 0 : Math.round(s * 0.22);
  const bg = transparent
    ? ""
    : `<rect width="${s}" height="${s}" rx="${rx}" fill="url(#bg)"/>
       <rect width="${s}" height="${s}" rx="${rx}" fill="url(#glass)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0B1F3A"/>
      <stop offset="0.5" stop-color="#1256B8"/>
      <stop offset="1" stop-color="#1769E0"/>
    </linearGradient>
    <radialGradient id="glass" cx="0.3" cy="0.22" r="0.75">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${bg}
  <g transform="translate(${p}, ${p}) scale(${scale})">
    <path d="M20 12.5c-2.6-1.9-5.9-2.6-9-2.2v16.2c3.1-.4 6.4.4 9 2.3V12.5Z" fill="#ffffff" fill-opacity="0.95"/>
    <path d="M20 12.5c2.6-1.9 5.9-2.6 9-2.2v16.2c-3.1-.4-6.4.4-9 2.3V12.5Z" fill="#ffffff" fill-opacity="0.75"/>
    <circle cx="20" cy="8.2" r="2.4" fill="#F2BE55"/>
  </g>
  ${transparent ? "" : `<path d="M0,0 H${s} V${Math.round(s * 0.42)} Q${Math.round(s * 0.5)},${Math.round(s * 0.52)} 0,${Math.round(s * 0.34)} Z" fill="#ffffff" fill-opacity="0.10"/>`}
</svg>`;
};

const out = path.join(process.cwd(), "public", "icons");
const android = path.join(out, "android");
await mkdir(out, { recursive: true });
await mkdir(android, { recursive: true });

const writePng = async (file, size, padding, opts) => {
  const buf = Buffer.from(svg(size, padding, opts));
  await sharp(buf).png().toFile(file);
};

await writePng(path.join(out, "icon-16x16.png"), 16, 2);
await writePng(path.join(out, "icon-32x32.png"), 32, 4);
await writePng(path.join(out, "icon-48x48.png"), 48, 6);
await writePng(path.join(out, "icon-192x192.png"), 192, 26);
await writePng(path.join(out, "icon-512x512.png"), 512, 70);
await writePng(path.join(out, "apple-touch-icon.png"), 180, 24);
await writePng(path.join(process.cwd(), "public", "apple-touch-icon.png"), 180, 24);
await writePng(path.join(out, "icon-maskable-512.png"), 512, 110, { maskable: true });
await writePng(path.join(android, "foreground-512.png"), 512, 110, { transparent: true });
await writePng(path.join(android, "background-512.png"), 512, 0);

console.log("Icons written to public/icons");
