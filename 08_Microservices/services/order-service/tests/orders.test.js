import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderService, createMemoryOrderStore } from '../src/orders.js';
import { createProductClient } from '../src/productClient.js';
import { createCircuitBreaker } from '../src/circuitBreaker.js';
import { HttpError, TransientError, CircuitOpenError } from '../src/errors.js';

const silent = { error: () => {} };
const user = { id: 'u1', role: 'user' };
const items = [{ productId: 1, quantity: 2 }];

function fakeClient(overrides = {}) {
  const calls = { reserve: [], release: [] };
  return {
    calls,
    async reserve(orderId, its) {
      calls.reserve.push({ orderId, items: its });
      return { lines: [{ productId: 1, name: 'Keyboard', unitPriceCents: 1000, quantity: 2 }], totalCents: 2000 };
    },
    async release(orderId) { calls.release.push(orderId); return { released: true }; },
    ...overrides,
  };
}
function fakeBus(fail = false) {
  const published = [];
  return { published, async publish(type, data) { if (fail) throw new Error('redis down'); published.push({ type, data }); } };
}
const make = (opts = {}) => {
  const client = opts.client ?? fakeClient();
  const bus = opts.bus ?? fakeBus();
  const service = createOrderService({ productClient: client, bus, store: opts.store, newId: () => 'order-1', log: silent });
  return { service, client, bus };
};

test('create reserves stock, saves the order with a price snapshot, and publishes order.created', async () => {
  const { service, client, bus } = make();
  const order = await service.create(user, items);

  assert.deepEqual(client.calls.reserve[0], { orderId: 'order-1', items });
  assert.equal(order.status, 'CONFIRMED');
  assert.equal(order.totalCents, 2000);
  assert.equal(order.items[0].name, 'Keyboard');
  assert.equal(bus.published[0].type, 'order.created');
  assert.equal(bus.published[0].data.orderId, 'order-1');
});

test('input is validated before any other service is called', async () => {
  const { service, client } = make();
  for (const bad of [undefined, [], 'x', [{ productId: 'abc', quantity: 1 }], [{ productId: 1, quantity: 0 }], [{ productId: 1, quantity: 500 }], Array(21).fill({ productId: 1, quantity: 1 })]) {
    await assert.rejects(service.create(user, bad), (e) => e.status === 400);
  }
  assert.equal(client.calls.reserve.length, 0);
});

test('when stock cannot be reserved (409) no order is saved and no event is published', async () => {
  const client = fakeClient({ async reserve() { throw new HttpError(409, 'Cannot reserve the requested items', [{ productId: 1, reason: 'insufficient_stock' }]); } });
  const { service, bus } = make({ client });
  await assert.rejects(service.create(user, items), (e) => e.status === 409 && e.details[0].reason === 'insufficient_stock');
  assert.equal(service.list(user.id).length, 0);
  assert.equal(bus.published.length, 0);
});

test('when the product service is down (503) the order fails cleanly', async () => {
  const client = fakeClient({ async reserve() { throw new TransientError(); } });
  const { service } = make({ client });
  await assert.rejects(service.create(user, items), (e) => e.status === 503);
  assert.equal(service.list(user.id).length, 0);
});

test('SAGA compensation: if saving the order fails after reserving, the reservation is released', async () => {
  const brokenStore = { ...createMemoryOrderStore(), save() { throw new Error('disk full'); } };
  const { service, client } = make({ store: brokenStore });
  await assert.rejects(service.create(user, items), /disk full/);
  assert.deepEqual(client.calls.release, ['order-1']);
});

test('a failing event bus does not undo a valid order', async () => {
  const { service } = make({ bus: fakeBus(true) });
  const order = await service.create(user, items);
  assert.equal(order.status, 'CONFIRMED');
});

test('orders are private: other users get 404, admins can see them', async () => {
  const { service } = make();
  await service.create(user, items);
  assert.throws(() => service.get('order-1', { id: 'u2', role: 'user' }), (e) => e.status === 404);
  assert.equal(service.get('order-1', { id: 'boss', role: 'admin' }).id, 'order-1');
  assert.throws(() => service.get('missing', user), (e) => e.status === 404);
  assert.equal(service.list('u2').length, 0);
});

test('cancel publishes order.cancelled; cancelling twice is rejected', async () => {
  const { service, bus } = make();
  await service.create(user, items);
  const cancelled = await service.cancel('order-1', user);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(bus.published.at(-1).type, 'order.cancelled');
  await assert.rejects(service.cancel('order-1', user), (e) => e.status === 409);
});

test('if order.cancelled cannot be published, stock is released by a direct call instead', async () => {
  const client = fakeClient();
  const bus = { published: [], publish: async (type) => { if (type === 'order.cancelled') throw new Error('redis down'); } };
  const { service } = make({ client, bus });
  await service.create(user, items);
  await service.cancel('order-1', user);
  assert.deepEqual(client.calls.release, ['order-1']);
});

test('circuit breaker: opens after 3 failures, fails fast, probes after the reset time, then closes', async () => {
  let t = 0;
  const breaker = createCircuitBreaker({ failureThreshold: 3, resetMs: 1000, now: () => t });
  let calls = 0;
  const failing = async () => { calls++; throw new TransientError(); };
  const working = async () => { calls++; return 'ok'; };

  for (let i = 0; i < 3; i++) await assert.rejects(breaker.run(failing));
  assert.equal(breaker.state, 'open');

  calls = 0;
  await assert.rejects(breaker.run(working), CircuitOpenError);
  assert.equal(calls, 0);

  t = 1000;
  assert.equal(breaker.state, 'half-open');
  assert.equal(await breaker.run(working), 'ok');
  assert.equal(breaker.state, 'closed');
});

test('circuit breaker: a failed probe re-opens it; business errors never trip it', async () => {
  let t = 0;
  const breaker = createCircuitBreaker({ failureThreshold: 2, resetMs: 1000, now: () => t });
  const fail = async () => { throw new TransientError(); };
  await assert.rejects(breaker.run(fail)); await assert.rejects(breaker.run(fail));
  t = 1000;
  await assert.rejects(breaker.run(fail));
  assert.equal(breaker.state, 'open');
  await assert.rejects(breaker.run(async () => 'x'), CircuitOpenError);

  const calm = createCircuitBreaker({ failureThreshold: 2 });
  const conflict = async () => { throw new HttpError(409, 'out of stock'); };
  for (let i = 0; i < 10; i++) await assert.rejects(calm.run(conflict, { isFailure: (e) => e instanceof TransientError }));
  assert.equal(calm.state, 'closed');
});

const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('client sends the internal key and a JSON body, and returns the data', async () => {
  let request;
  const client = createProductClient({ baseUrl: 'http://product:3002', internalKey: 'k', fetchImpl: async (url, init) => { request = { url, init }; return response(200, { totalCents: 5 }); } });
  assert.deepEqual(await client.reserve('o1', items), { totalCents: 5 });
  assert.equal(request.url, 'http://product:3002/internal/reserve');
  assert.equal(request.init.headers['x-internal-key'], 'k');
  assert.deepEqual(JSON.parse(request.init.body), { orderId: 'o1', items });
  assert.ok(request.init.signal, 'a timeout signal must be set');
});

test('client: 409 is passed through with details and is NOT retried', async () => {
  let calls = 0;
  const client = createProductClient({ baseUrl: 'http://p', internalKey: 'k', fetchImpl: async () => { calls++; return response(409, { error: { message: 'no stock', details: [{ productId: 1 }] } }); } });
  await assert.rejects(client.reserve('o1', items), (e) => e.status === 409 && e.details[0].productId === 1);
  assert.equal(calls, 1);
});

test('client: a transient failure is retried once and can succeed', async () => {
  let calls = 0;
  const client = createProductClient({ baseUrl: 'http://p', internalKey: 'k', fetchImpl: async () => { if (++calls === 1) throw new Error('ECONNRESET'); return response(200, { ok: true }); } });
  assert.deepEqual(await client.reserve('o1', items), { ok: true });
  assert.equal(calls, 2);
});

test('client: network errors, timeouts and 5xx all become 503', async () => {
  const run = (fetchImpl) => createProductClient({ baseUrl: 'http://p', internalKey: 'k', fetchImpl, retries: 0, breaker: createCircuitBreaker({ failureThreshold: 99 }) }).reserve('o', items);
  await assert.rejects(run(async () => { throw new Error('ECONNREFUSED'); }), (e) => e.status === 503);
  await assert.rejects(run(async () => { throw new DOMException('timed out', 'TimeoutError'); }), (e) => e.status === 503);
  await assert.rejects(run(async () => response(500, {})), (e) => e.status === 503);
  await assert.rejects(run(async () => response(401, {})), (e) => e.status === 503);
});

test('client: after repeated failures the breaker opens and stops calling the service', async () => {
  let calls = 0;
  const client = createProductClient({ baseUrl: 'http://p', internalKey: 'k', fetchImpl: async () => { calls++; throw new Error('down'); }, retries: 0 });
  for (let i = 0; i < 3; i++) await assert.rejects(client.reserve('o', items));
  assert.equal(calls, 3);
  await assert.rejects(client.reserve('o', items), (e) => e instanceof CircuitOpenError);
  assert.equal(calls, 3, 'no request is made while the circuit is open');
});
