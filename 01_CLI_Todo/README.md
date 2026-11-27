# 02 · CLI Todo

A command-line todo manager that stores data in a local JSON file.

**Concepts practiced:** `fs` (sync read/write), `readline` (interactive prompt), `process.argv` (parsing CLI args), JSON storage, basic error handling, ES modules.

## Run it

No dependencies to install.

```bash
node index.js add "Learn Node.js"
node index.js add Buy milk
node index.js list
node index.js done 1
node index.js list --pending
node index.js edit 2 "Buy oat milk"
node index.js remove 2
node index.js clear            # deletes all completed todos
node index.js interactive      # prompt mode, type "exit" to quit
node index.js help
```

Store the data somewhere else with an env variable:

```bash
TODO_FILE=/tmp/work-todos.json node index.js list
```

## How it works

1. `process.argv` gives `[node, script, command, ...args]`. Everything after the script path is destructured into `cmd` and `args`.
2. A `commands` object maps command names to handler functions, which keeps `add`, `done`, etc. easy to extend.
3. Every command loads the JSON file, changes the array, and saves it back (`loadTodos` / `saveTodos`).
4. `interactive` opens a `readline` interface and sends each typed line through the same `run()` function.

## Ideas to extend

- [ ] Add due dates and a `list --overdue` filter
- [ ] Add priorities (`high`/`medium`/`low`) and sort by them
- [ ] Switch to `fs.promises` and async/await
- [ ] Add colours with ANSI codes (no library needed)
- [ ] Make it installable globally with `npm link` (the `bin` field is already set)

## What I learned

_Write 3-4 lines here after you finish the project._
