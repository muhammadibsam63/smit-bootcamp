import fs from "fs";
import path from "path";

const dir = path.join(process.cwd(), "public");
const sizes = [16, 32, 48];
const pngs = sizes.map((s) => fs.readFileSync(path.join(dir, "icons", `icon-${s}x${s}.png`)));

// ICO header
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(sizes.length, 4);

let offset = 6 + 16 * sizes.length;
const entries = [];
for (let i = 0; i < sizes.length; i++) {
  const s = sizes[i];
  const data = pngs[i];
  const entry = Buffer.alloc(16);
  entry.writeUInt8(s === 256 ? 0 : s, 0);
  entry.writeUInt8(s === 256 ? 0 : s, 1);
  entry.writeUInt8(0, 2); // color count
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bit count
  entry.writeUInt32LE(data.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += data.length;
}

const out = Buffer.concat([header, ...entries, ...pngs]);
fs.writeFileSync(path.join(dir, "favicon.ico"), out);
console.log("favicon.ico written");
