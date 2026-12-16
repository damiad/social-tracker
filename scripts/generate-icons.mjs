/**
 * Rasterize public/icon.svg into PWA / home-screen icon sizes.
 * Run: node scripts/generate-icons.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const svg = readFileSync(resolve(root, "public/icon.svg"));

async function writePng(name, size) {
  const buf = await sharp(svg).resize(size, size).png().toBuffer();
  writeFileSync(resolve(root, "public", name), buf);
  console.log(`wrote public/${name} (${size}x${size})`);
  return buf;
}

const png16 = await writePng("favicon-16x16.png", 16);
const png32 = await writePng("favicon-32x32.png", 32);
await writePng("apple-touch-icon.png", 180);
await writePng("logo192.png", 192);
await writePng("logo512.png", 512);

const ico = await pngToIco([png16, png32]);
writeFileSync(resolve(root, "public/favicon.ico"), ico);
console.log("wrote public/favicon.ico");
