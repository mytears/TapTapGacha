const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'android/app/build/generated/cardBackIcons');

async function icon(size, cardHeight, transparent) {
  const card = await sharp(path.join(root, 'assets/card-back.svg'), { density: 300 })
    .resize({ height: cardHeight }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4,
    background: transparent ? '#00000000' : '#102b28' } })
    .composite([{ input: card, gravity: 'centre' }]).png().toBuffer();
}

(async () => {
  for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const folder = path.join(output, `mipmap-${density}`);
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(path.join(folder, 'ic_launcher.png'), await icon(Math.round(48 * scale), Math.round(38 * scale), false));
    // Keep the entire card inside the adaptive icon's central safe circle.
    await fs.writeFile(path.join(folder, 'ic_launcher_foreground.png'), await icon(Math.round(108 * scale), Math.round(52 * scale), true));
  }
  const preview = path.join(root, 'output/android');
  await fs.mkdir(preview, { recursive: true });
  await fs.writeFile(path.join(preview, 'card-back-icon.png'), await icon(512, 400, false));
  console.log('Generated Android launcher icons from assets/card-back.svg');
})().catch(error => { console.error(error); process.exitCode = 1; });
