import fs from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';

const CATEGORIES = {
  Images: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp'],
  Documents: ['.pdf', '.doc', '.docx', '.txt', '.md', '.ppt', '.pptx', '.xls', '.xlsx', '.csv'],
  Videos: ['.mp4', '.mkv', '.mov', '.avi', '.webm'],
  Audio: ['.mp3', '.wav', '.flac', '.aac', '.m4a'],
  Archives: ['.zip', '.rar', '.7z', '.tar', '.gz'],
  Code: ['.js', '.ts', '.py', '.java', '.cpp', '.c', '.html', '.css', '.json'],
};
const OTHERS = 'Others';
const CATEGORY_NAMES = new Set([...Object.keys(CATEGORIES), OTHERS]);

function categoryFor(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  for (const [category, extensions] of Object.entries(CATEGORIES)) {
    if (extensions.includes(ext)) return category;
  }
  return OTHERS;
}

async function* walk(dir, { recursive, root = dir }) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue; // skip hidden files

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (dir === root && CATEGORY_NAMES.has(entry.name)) continue;
      if (recursive) yield* walk(fullPath, { recursive, root });
    } else if (entry.isFile()) {
      yield fullPath;
    }
  }
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function uniquePath(dir, fileName) {
  const { name, ext } = path.parse(fileName);
  let candidate = path.join(dir, fileName);
  let counter = 1;
  while (await exists(candidate)) {
    candidate = path.join(dir, `${name} (${counter})${ext}`);
    counter++;
  }
  return candidate;
}

async function transfer(src, dest, { copy }) {
  if (!copy) {
    try {
      await fs.rename(src, dest);
      return;
    } catch (err) {
      if (err.code !== 'EXDEV') throw err;
    }
  }
  await pipeline(createReadStream(src), createWriteStream(dest, { flags: 'wx' }));
  if (!copy) await fs.unlink(src);
}

async function removeEmptyDirs(dir, root) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (dir === root && CATEGORY_NAMES.has(entry.name)) continue;
    await removeEmptyDirs(path.join(dir, entry.name), root);
  }
  if (dir !== root && (await fs.readdir(dir)).length === 0) {
    await fs.rmdir(dir);
  }
}

function printHelp() {
  console.log(`
File Organizer

Usage: node organizer.js <folder> [options]

Options:
  --recursive   Also organize files inside sub-folders
  --dry-run     Show what would happen without touching any file
  --copy        Copy files instead of moving them (uses streams)
  --help        Show this message
`);
}

async function main() {
  const args = process.argv.slice(2);
  const flags = new Set(args.filter((a) => a.startsWith('--')));
  const positional = args.filter((a) => !a.startsWith('--'));

  if (flags.has('--help') || positional.length === 0) {
    printHelp();
    return;
  }

  const root = path.resolve(positional[0]);
  const options = {
    recursive: flags.has('--recursive'),
    dryRun: flags.has('--dry-run'),
    copy: flags.has('--copy'),
  };

  let stat;
  try {
    stat = await fs.stat(root);
  } catch {
    console.error(`Folder not found: ${root}`);
    process.exitCode = 1;
    return;
  }
  if (!stat.isDirectory()) {
    console.error(`Not a folder: ${root}`);
    process.exitCode = 1;
    return;
  }

  console.log(`${options.dryRun ? '[DRY RUN] ' : ''}Organizing: ${root}\n`);

  const counts = {};
  let total = 0;
  let failed = 0;

  for await (const file of walk(root, { recursive: options.recursive })) {
    const fileName = path.basename(file);
    const category = categoryFor(fileName);
    const destDir = path.join(root, category);

    try {
      if (options.dryRun) {
        console.log(`${path.relative(root, file)}  ->  ${category}/`);
      } else {
        await fs.mkdir(destDir, { recursive: true });
        const dest = await uniquePath(destDir, fileName);
        await transfer(file, dest, options);
        console.log(`${path.relative(root, file)}  ->  ${path.relative(root, dest)}`);
      }
      counts[category] = (counts[category] || 0) + 1;
      total++;
    } catch (err) {
      failed++;
      console.error(`Failed: ${file} (${err.message})`);
    }
  }

  if (options.recursive && !options.dryRun && !options.copy) {
    await removeEmptyDirs(root, root);
  }

  console.log('\nSummary');
  if (total === 0) console.log('  Nothing to organize.');
  for (const [category, count] of Object.entries(counts)) {
    console.log(`  ${category.padEnd(10)} ${count}`);
  }
  console.log(`  ${'Total'.padEnd(10)} ${total}${failed ? `  (${failed} failed)` : ''}`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
