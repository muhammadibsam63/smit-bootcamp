import sharp from "sharp";
import fs from "fs";
const pub=new URL("../public",import.meta.url).pathname;
const capSymbol=`
 <g fill="#ffffff">
  <path d="M256 96 L446 190 L256 284 L66 190 Z"/>
  <path d="M148 232 L256 286 L364 232 L364 312 C364 358 148 358 148 312 Z"/>
  <path d="M248 368 C214 344 162 336 104 348 L104 436 C162 424 214 432 248 456 Z"/>
  <path d="M264 368 C298 344 350 336 408 348 L408 436 C350 424 298 432 264 456 Z"/>
 </g>
 <path d="M428 198 V292" stroke="#ffffff" stroke-width="15" stroke-linecap="round"/>
 <circle cx="428" cy="310" r="17" fill="#ffffff"/>`;
const capSvg=(maskable)=>`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
 <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
 <stop offset="0" stop-color="#0B896B"/><stop offset=".55" stop-color="#075443"/><stop offset="1" stop-color="#04382C"/>
 </linearGradient></defs>
 <rect width="512" height="512" rx="${maskable?0:112}" fill="url(#bg)"/>
 ${maskable?`<g transform="translate(256 256) scale(0.78) translate(-256 -256)">${capSymbol}</g>`:capSymbol}
</svg>`;
const sSvg=`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
 <defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10295C"/><stop offset="1" stop-color="#050F2B"/></linearGradient>
  <linearGradient id="s" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#F7C948"/><stop offset=".45" stop-color="#E5B94F"/><stop offset=".72" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F2D58A"/></linearGradient>
 </defs>
 <rect width="512" height="512" rx="112" fill="url(#bg)"/>
 <path d="M352 158 C322 104 238 82 190 116 C142 150 146 214 196 240 C246 266 330 258 356 306 C384 358 338 424 256 428 C196 431 152 402 132 356" fill="none" stroke="url(#s)" stroke-width="66" stroke-linecap="round"/>
</svg>`;
async function png(svg,size,out){await sharp(Buffer.from(svg)).resize(size,size).png().toFile(out);console.log(out,size);}
await png(capSvg(false),512,`${pub}/icons/app-icon-512.png`);
await png(capSvg(false),192,`${pub}/icons/app-icon-192.png`);
await png(capSvg(true),512,`${pub}/icons/app-icon-maskable-512.png`);
await png(capSvg(true),192,`${pub}/icons/app-icon-maskable-192.png`);
await png(capSvg(true),180,`${pub}/apple-touch-icon.png`);
await png(capSvg(true),180,`${pub}/icons/apple-touch-icon.png`);
for(const s of [16,32,48]) await png(sSvg,s,`${pub}/icons/favicon-${s}x${s}.png`);
fs.writeFileSync(`${pub}/favicon.svg`,sSvg+"\n");
// ICO from favicon pngs
const sizes=[16,32,48];const pngs=sizes.map(s=>fs.readFileSync(`${pub}/icons/favicon-${s}x${s}.png`));
const header=Buffer.alloc(6);header.writeUInt16LE(1,2);header.writeUInt16LE(3,4);
let offset=6+48;const entries=[];
sizes.forEach((s,i)=>{const e=Buffer.alloc(16);e.writeUInt8(s,0);e.writeUInt8(s,1);e.writeUInt16LE(1,4);e.writeUInt16LE(32,6);e.writeUInt32LE(pngs[i].length,8);e.writeUInt32LE(offset,12);offset+=pngs[i].length;entries.push(e);});
fs.writeFileSync(`${pub}/favicon.ico`,Buffer.concat([header,...entries,...pngs]));

// v3 versioned filenames: force browsers/installed PWAs past immutable caches of old icon URLs.
await png(capSvg(false),512,`${pub}/icons/app-icon-v3-512.png`);
await png(capSvg(false),192,`${pub}/icons/app-icon-v3-192.png`);
await png(capSvg(true),512,`${pub}/icons/app-icon-v3-maskable-512.png`);
await png(capSvg(true),192,`${pub}/icons/app-icon-v3-maskable-192.png`);
// Overwrite legacy icon filenames so any stale reference serves the new identity, never the old blue book.
await png(capSvg(false),512,`${pub}/icons/icon-512x512.png`);
await png(capSvg(false),192,`${pub}/icons/icon-192x192.png`);
await png(capSvg(true),512,`${pub}/icons/icon-maskable-512.png`);
for(const s of [16,32,48]) await png(sSvg,s,`${pub}/icons/icon-${s}x${s}.png`);
console.log("brand icons generated");
