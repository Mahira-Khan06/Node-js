import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';

const envelope = (type, data) => ({ id: randomUUID(), type, at: new Date().toISOString(), data });

export function createMemoryEventBus() {
  const emitter = new EventEmitter();
  return {
    async publish(type, data) { emitter.emit(type, envelope(type, data)); },
    async subscribe(type, handler) { emitter.on(type, handler); },
    async close() { emitter.removeAllListeners(); },
  };
}

export async function createRedisEventBus(url, { log = console } = {}) {
  const { default: Redis } = await import('ioredis');
  const pub = new Redis(url);
  const sub = new Redis(url); // a connection in subscriber mode cannot publish, so we need two
  const handlers = new Map();

  sub.on('message', (channel, raw) => {
    let message;
    try { message = JSON.parse(raw); } catch { return log.error(`Dropping malformed message on ${channel}`); }
    for (const handler of handlers.get(channel) ?? []) {
      Promise.resolve(handler(message)).catch((err) => log.error(`Handler for ${channel} failed: ${err.message}`));
    }
  });

  return {
    publish: (type, data) => pub.publish(type, JSON.stringify(envelope(type, data))),
    async subscribe(type, handler) {
      if (!handlers.has(type)) { handlers.set(type, []); await sub.subscribe(type); }
      handlers.get(type).push(handler);
    },
    async close() { await Promise.all([pub.quit(), sub.quit()]); },
  };
}
