import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';

// Crop the original blue W without redrawing or recoloring the brand mark.
await sharp(fileURLToPath(new URL('../public/admin/images/wego-logo.png', import.meta.url)))
  .extract({ left: 0, top: 0, width: 59, height: 53 })
  .trim()
  .resize(56, 56, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .extend({ top: 4, bottom: 4, left: 4, right: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(fileURLToPath(new URL('../public/admin/images/favicon.png', import.meta.url)));

const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map((size) =>
    sharp(fileURLToPath(new URL('../public/admin/images/favicon.png', import.meta.url)))
      .resize(size, size)
      .png()
      .toBuffer(),
  ),
);
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
images.forEach((image, index) => {
  const entry = 6 + index * 16;
  directory[entry] = sizes[index];
  directory[entry + 1] = sizes[index];
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(image.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += image.length;
});
await writeFile(
  new URL('../public/favicon.ico', import.meta.url),
  Buffer.concat([directory, ...images]),
);
