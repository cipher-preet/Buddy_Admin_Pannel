import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const buildDir = path.join(root, "build");
const svgPath = path.join(buildDir, "icon.svg");

const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];

async function main() {
  if (!fs.existsSync(svgPath)) {
    throw new Error(`Missing icon source: ${svgPath}`);
  }

  fs.mkdirSync(buildDir, { recursive: true });

  const pngBuffers = [];
  for (const size of sizes) {
    const buffer = await sharp(svgPath)
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    const outPath = path.join(buildDir, `icon-${size}.png`);
    fs.writeFileSync(outPath, buffer);

    if ([16, 24, 32, 48, 64, 128, 256].includes(size)) {
      pngBuffers.push(buffer);
    }

    if (size === 256) {
      fs.writeFileSync(path.join(buildDir, "icon.png"), buffer);
    }

    if (size === 512) {
      fs.writeFileSync(path.join(root, "build", "icon-512.png"), buffer);
    }
  }

  const ico = await pngToIco(pngBuffers);
  fs.writeFileSync(path.join(buildDir, "icon.ico"), ico);

  console.log("Generated Windows icons in build/");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
