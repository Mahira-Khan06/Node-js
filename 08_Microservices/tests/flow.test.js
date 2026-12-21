/**
 * System test: the REAL logic of all three services wired together in one process.
 * (HTTP and Redis are replaced by direct calls and an in-memory event bus.)
 * It checks that the pieces fit: tokens, stock reservation, events, cancellation, retries.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../services/auth-service/src/authService.js';
import { signToken } from '../services/auth-service/src/jwt.js';
import { verifyToken as verifyInProductService } from '../services/product-service/src/jwt.js';
import { verifyToken as verifyInOrderService } from '../services/order-service/src/jwt.js';
import { createInventory } from '../services/product-service/src/inventory.js';
import { createMemoryEventBus } from '../services/product-service/src/eventBus.js';
import { createOrderService } from '../services/order-service/src/orders.js';

const SECRET = 'shared-secret';

function system() {
  const inventory = createInventory();
  const lamp = inventory.create({ name: 'Lamp', priceCents: 2500, stock: 3 });
  const desk = inventory.create({ name: 'Desk', priceCents: 15000, stock: 1 });

  // Stands in for the HTTP call order-service -> product-service /internal/*
  const productClient = {
    reserve: async (orderId, items) => inventory.reserve(orderId, items),
    release: async (orderId) => ({ released: inventory.release(orderId) }),
  };

  const bus = createMemoryEventBus();
  bus.subscribe('order.created', ({ data }) => inventory.recordSale(data.orderId));
  bus.subscribe('order.cancelled', ({ data }) => inventory.release(data.orderId));

  let n = 0;
  const orders = createOrderService({ productClient, bus, newId: () => `order-${++n}`, log: { error() {} } });
  return { inventory, orders, lamp, desk, productClient };
}
const alice = { id: 'alice', role: 'user' };
const bob = { id: 'bob', role: 'user' };

test('a token issued by the auth service is accepted by the other services, and a forged one is not', async () => {
  const auth = createAuthService({ jwtSecret: SECRET });
  await auth.register({ email: 'a@b.co', password: 'Password123' }, { role: 'admin' });
  const { token } = await auth.login({ email: 'a@b.co', password: 'Password123' });

  assert.equal(verifyInProductService(token, SECRET).role, 'admin');
  assert.equal(verifyInOrderService(token, SECRET).email, 'a@b.co');
  assert.throws(() => verifyInOrderService(signToken({ sub: 'x', role: 'admin' }, 'attacker-secret'), SECRET), (e) => e.code === 'BAD_SIGNATURE');
});

test('placing an order reserves stock and the event updates sales; cancelling reverses both', async () => {
  const { inventory, orders, lamp } = system();

  const order = await orders.create(alice, [{ productId: lamp.id, quantity: 2 }]);
  assert.equal(order.totalCents, 5000);
  assert.equal(inventory.get(lamp.id).stock, 1);
  assert.equal(inventory.get(lamp.id).soldCount, 2); // product-service reacted to "order.created"

  await orders.cancel(order.id, alice);
  assert.equal(inventory.get(lamp.id).stock, 3);     // ...and to "order.cancelled"
  assert.equal(inventory.get(lamp.id).soldCount, 0);
});

test('two customers, one item left: exactly one order succeeds and the loser gets a clear 409', async () => {
  const { inventory, orders, desk } = system();
  const results = await Promise.allSettled([
    orders.create(alice, [{ productId: desk.id, quantity: 1 }]),
    orders.create(bob, [{ productId: desk.id, quantity: 1 }]),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const loser = results.find((r) => r.status === 'rejected').reason;
  assert.equal(loser.status, 409);
  assert.equal(loser.details[0].reason, 'insufficient_stock');
  assert.equal(inventory.get(desk.id).stock, 0);
});

test('a multi-item order that cannot be fully satisfied changes nothing', async () => {
  const { inventory, orders, lamp, desk } = system();
  await assert.rejects(orders.create(alice, [{ productId: lamp.id, quantity: 1 }, { productId: desk.id, quantity: 5 }]), (e) => e.status === 409);
  assert.equal(inventory.get(lamp.id).stock, 3);
  assert.equal(orders.list('alice').length, 0);
});

test('retrying the same reservation (network retry) does not take stock twice', async () => {
  const { inventory, productClient, lamp } = system();
  await productClient.reserve('retry-1', [{ productId: lamp.id, quantity: 2 }]);
  await productClient.reserve('retry-1', [{ productId: lamp.id, quantity: 2 }]); // the response was lost, the caller tries again
  assert.equal(inventory.get(lamp.id).stock, 1);
});

test('duplicate delivery of the same events is harmless (idempotent consumers)', async () => {
  const { inventory, orders, lamp } = system();
  const order = await orders.create(alice, [{ productId: lamp.id, quantity: 1 }]);
  inventory.recordSale(order.id); inventory.recordSale(order.id); // "order.created" delivered again
  assert.equal(inventory.get(lamp.id).soldCount, 1);
  await orders.cancel(order.id, alice);
  inventory.release(order.id); inventory.release(order.id);       // "order.cancelled" delivered again
  assert.equal(inventory.get(lamp.id).stock, 3);
});
