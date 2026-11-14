# 03 · File Organizer

A CLI tool that sorts the files in a folder into category folders (`Images/`, `Documents/`, `Videos/`, ...).

**Concepts practiced:** `path` module, `fs.promises`, async/await, async generators for recursive directory walking, streams (`pipeline`, `createReadStream`, `createWriteStream`), error codes (`ENOENT`, `EXDEV`), CLI flags.

## Run it

No dependencies to install.

```bash
node create-sample.js                                   # makes ./sample-messy-folder
node organizer.js ./sample-messy-folder --dry-run       # preview only
node organizer.js ./sample-messy-folder --recursive     # actually move files
node organizer.js ./sample-messy-folder --copy          # copy instead of move
node organizer.js --help
```

| Flag | Meaning |
|------|---------|
| `--recursive` | Also organize files inside sub-folders (empty folders are removed afterwards) |
| `--dry-run` | Print what would happen, change nothing |
| `--copy` | Copy files with streams instead of moving them |

## How it works

1. `walk()` is an **async generator**: it yields file paths one at a time and calls itself for sub-folders (`yield*`).
2. `categoryFor()` looks at `path.extname()` and finds the matching category from the `CATEGORIES` map.
3. `uniquePath()` avoids overwriting: a second `photo.jpg` becomes `photo (1).jpg`.
4. `transfer()` tries `fs.rename()` first (instant). If the file is on another disk (`EXDEV`) or `--copy` is used, it streams the data with `pipeline()`.
5. Category folders at the top level are skipped, so running the tool twice is safe.

## Ideas to extend

- [ ] Add a config file (`organizer.config.json`) for custom categories
- [ ] Organize by date (`2026/11/`) using `fs.stat().mtime`
- [ ] Add an `--undo` option by saving a log of moves
- [ ] Move files in parallel with `Promise.all` (and think about why this can be risky)
- [ ] Watch a folder (`fs.watch`) and organize new files automatically

## What I learned

_Write 3-4 lines here after you finish the project._
