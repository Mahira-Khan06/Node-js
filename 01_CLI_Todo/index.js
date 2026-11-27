import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Override the storage location with:  TODO_FILE=/tmp/my.json node index.js list
const DB_FILE = process.env.TODO_FILE || path.join(__dirname, 'todos.json');

let isInteractive = false;
function loadTodos() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    if (err instanceof SyntaxError) {
      console.error(`Could not read ${DB_FILE}: the file is not valid JSON.`);
      process.exit(1);
    }
    throw err;
  }
}

function saveTodos(todos) {
  fs.writeFileSync(DB_FILE, JSON.stringify(todos, null, 2));
}

function fail(message) {
  console.error(`Error: ${message}`);
  if (!isInteractive) process.exitCode = 1;
}

function parseId(value) {
  const id = Number.parseInt(value, 10);
  if (Number.isNaN(id)) {
    fail('Please provide a numeric todo id, e.g. "done 2".');
    return null;
  }
  return id;
}

function nextId(todos) {
  return todos.reduce((max, t) => Math.max(max, t.id), 0) + 1;
}

function formatTodo(t) {
  const box = t.done ? '[x]' : '[ ]';
  return `${box} ${String(t.id).padStart(2)}. ${t.text}`;
}

const commands = {
  add(args) {
    const text = args.join(' ').trim();
    if (!text) return fail('Usage: add <text>');
    const todos = loadTodos();
    const todo = { id: nextId(todos), text, done: false, createdAt: new Date().toISOString() };
    todos.push(todo);
    saveTodos(todos);
    console.log(`Added: ${formatTodo(todo)}`);
  },

  list(args) {
    const flag = args[0];
    let todos = loadTodos();
    if (flag === '--done') todos = todos.filter((t) => t.done);
    else if (flag === '--pending') todos = todos.filter((t) => !t.done);

    if (todos.length === 0) return console.log('No todos found.');
    todos.forEach((t) => console.log(formatTodo(t)));
    const doneCount = todos.filter((t) => t.done).length;
    console.log(`\n${doneCount}/${todos.length} completed`);
  },

  done(args) {
    const id = parseId(args[0]);
    if (id === null) return;
    const todos = loadTodos();
    const todo = todos.find((t) => t.id === id);
    if (!todo) return fail(`No todo with id ${id}.`);
    todo.done = true;
    todo.completedAt = new Date().toISOString();
    saveTodos(todos);
    console.log(`Completed: ${formatTodo(todo)}`);
  },

  undo(args) {
    const id = parseId(args[0]);
    if (id === null) return;
    const todos = loadTodos();
    const todo = todos.find((t) => t.id === id);
    if (!todo) return fail(`No todo with id ${id}.`);
    todo.done = false;
    delete todo.completedAt;
    saveTodos(todos);
    console.log(`Reopened: ${formatTodo(todo)}`);
  },

  edit(args) {
    const id = parseId(args[0]);
    if (id === null) return;
    const text = args.slice(1).join(' ').trim();
    if (!text) return fail('Usage: edit <id> <new text>');
    const todos = loadTodos();
    const todo = todos.find((t) => t.id === id);
    if (!todo) return fail(`No todo with id ${id}.`);
    todo.text = text;
    saveTodos(todos);
    console.log(`Updated: ${formatTodo(todo)}`);
  },

  remove(args) {
    const id = parseId(args[0]);
    if (id === null) return;
    const todos = loadTodos();
    const index = todos.findIndex((t) => t.id === id);
    if (index === -1) return fail(`No todo with id ${id}.`);
    const [removed] = todos.splice(index, 1);
    saveTodos(todos);
    console.log(`Removed: ${formatTodo(removed)}`);
  },

  clear() {
    const todos = loadTodos();
    const remaining = todos.filter((t) => !t.done);
    saveTodos(remaining);
    console.log(`Cleared ${todos.length - remaining.length} completed todo(s).`);
  },

  interactive() {
    if (isInteractive) return console.log('Already in interactive mode.');
    isInteractive = true;

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: 'todo> ',
    });

    console.log('Interactive mode. Type "help" for commands, "exit" to quit.');
    rl.prompt();

    rl.on('line', (line) => {
      const [cmd, ...rest] = line.trim().split(/\s+/).filter(Boolean);
      if (!cmd) return rl.prompt();
      if (cmd === 'exit' || cmd === 'quit') return rl.close();
      run(cmd, rest);
      rl.prompt();
    });

    rl.on('close', () => console.log('Bye!'));
  },

  help() {
    console.log(`
CLI Todo

Usage: node index.js <command> [args]

Commands:
  add <text>            Add a new todo
  list [--pending|--done]  Show todos (optionally filtered)
  done <id>             Mark a todo as completed
  undo <id>             Mark a todo as not completed
  edit <id> <text>      Change a todo's text
  remove <id>           Delete a todo
  clear                 Delete all completed todos
  interactive           Start an interactive prompt (type "exit" to quit)
  help                  Show this message

Data is stored in: ${DB_FILE}
`);
  },
};

function run(cmd, args) {
  const handler = commands[cmd];
  if (!handler) {
    fail(`Unknown command "${cmd}". Run "help" to see available commands.`);
    return;
  }
  handler(args);
}

const [, , cmd = 'help', ...args] = process.argv;
run(cmd, args);
