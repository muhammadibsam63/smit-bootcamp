// Generates the PWA icons from the SMIT BOOTCAMP logo mark.
// Usage: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdir } from "fs/promises";
import path from "path";

const svg = (size, padding) => {
  const s = size;
  const p = padding;
  const inner = s - p * 2;
  const scale = inner / 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2868A8"/><stop offset="0.55" stop-color="#397FC1"/><stop offset="1" stop-color="#5AA0DC"/>
    </linearGradient>
  </defs>
  <rect width="${s}" height="${s}" rx="${padding ? s * 0.22 : 0}" fill="url(#bg)"/>
  <g transform="translate(${p}, ${p}) scale(${scale})">
    <path d="M20 12.5c-2.6-1.9-5.9-2.6-9-2.2v16.2c3.1-.4 6.4.4 9 2.3V12.5Z" fill="#ffffff" fill-opacity="0.94"/>
    <path d="M20 12.5c2.6-1.9 5.9-2.6 9-2.2v16.2c-3.1-.4-6.4.4-9 2.3V12.5Z" fill="#ffffff" fill-opacity="0.74"/>
    <circle cx="20" cy="8.2" r="2.4" fill="#E3A94F"/>
  </g>
</svg>`;
};

const out = path.join(process.cwd(), "public", "icons");
await mkdir(out, { recursive: true });
await sharp(Buffer.from(svg(192, 26))).png().toFile(path.join(out, "icon-192.png"));
await sharp(Buffer.from(svg(512, 70))).png().toFile(path.join(out, "icon-512.png"));
await sharp(Buffer.from(svg(180, 24))).png().toFile(path.join(out, "apple-touch-icon.png"));
// Maskable: full-bleed background with the mark inside the safe zone.
await sharp(Buffer.from(svg(512, 110).replace(`rx="${512 * 0.22}"`, `rx="0"`))).png().toFile(path.join(out, "icon-maskable-512.png"));
console.log("Icons written to public/icons");
