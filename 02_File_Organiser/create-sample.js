import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.join(here, 'sample-messy-folder');

const files = [
  'holiday.jpg', 'logo.png', 'resume.pdf', 'notes.txt', 'budget.xlsx',
  'song.mp3', 'clip.mp4', 'backup.zip', 'app.js', 'styles.css',
  'mystery.xyz', 'README',
  'old-stuff/photo.jpg', 'old-stuff/essay.docx',
  'old-stuff/deep/photo.jpg', 'old-stuff/deep/script.py',
];

for (const file of files) {
  const target = path.join(base, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `dummy content for ${file}\n`);
}
console.log(`Created ${files.length} sample files in ${base}`);
