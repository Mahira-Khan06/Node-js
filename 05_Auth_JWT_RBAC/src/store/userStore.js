/**
 * A tiny user "database": an array persisted to a JSON file.
 * It keeps this project focused on auth. In a real app replace it with
 * MongoDB (project 10) or Postgres (project 13); the service would not change much.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import AppError from '../utils/AppError.js';

export const ROLES = ['user', 'moderator', 'admin'];

/** Never send password hashes or sessions to clients. */
export const toPublic = ({ id, email, name, role, createdAt }) => ({ id, email, name, role, createdAt });

export class UserStore {
  constructor(filePath = null) {
    this.filePath = filePath;
    this.users = [];
    if (filePath && fs.existsSync(filePath)) {
      this.users = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  }

  /** Write to a temp file then rename, so a crash cannot leave a half-written file. */
  save() {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.users, null, 2));
    fs.renameSync(tmp, this.filePath);
  }

  findById(id) {
    return this.users.find((u) => u.id === id) ?? null;
  }

  findByEmail(email) {
    const wanted = String(email).trim().toLowerCase();
    return this.users.find((u) => u.email === wanted) ?? null;
  }

  list() {
    return [...this.users];
  }

  create({ email, name, passwordHash, role = 'user' }) {
    if (!ROLES.includes(role)) throw new AppError(`Unknown role "${role}"`, 400);
    const normalized = String(email).trim().toLowerCase();
    if (this.findByEmail(normalized)) throw new AppError('Email is already registered', 409);

    const user = {
      id: randomUUID(),
      email: normalized,
      name: String(name).trim(),
      passwordHash,
      role,
      sessions: [], // one entry per logged-in device: { id, tokenHash, createdAt, expiresAt }
      createdAt: new Date().toISOString(),
    };
    this.users.push(user);
    this.save();
    return user;
  }

  update(id, changes) {
    const user = this.findById(id);
    if (!user) throw new AppError('User not found', 404);
    Object.assign(user, changes);
    this.save();
    return user;
  }

  remove(id) {
    const index = this.users.findIndex((u) => u.id === id);
    if (index === -1) throw new AppError('User not found', 404);
    this.users.splice(index, 1);
    this.save();
  }
}
