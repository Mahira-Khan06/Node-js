import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInventory } from '../src/inventory.js';
import { createMemoryEventBus } from '../src/eventBus.js';

function shop() {
  const inventory = createInventory();
  const keyboard = inventory.create({ name: 'Keyboard', priceCents: 8999, stock: 5 });
  const mouse = inventory.create({ name: 'Mouse', priceCents: 2999, stock: 2 });
  return { inventory, keyboard, mouse };
}
const status = (s) => (e) => e.status === s;

test('create validates input; get/list work', () => {
  const { inventory, keyboard } = shop();
  assert.throws(() => inventory.create({ name: '', priceCents: 0.5, stock: -1 }), (e) => e.status === 400 && e.details.length === 3);
  assert.equal(inventory.get(keyboard.id).name, 'Keyboard');
  assert.equal(inventory.list().length, 2);
  assert.throws(() => inventory.get(99), status(404));
});

test('reserve takes stock and returns priced lines', () => {
  const { inventory, keyboard, mouse } = shop();
  const result = inventory.reserve('order-1', [{ productId: keyboard.id, quantity: 2 }, { productId: mouse.id, quantity: 1 }]);
  assert.equal(result.totalCents, 2 * 8999 + 2999);
  assert.deepEqual(result.lines[0], { productId: keyboard.id, name: 'Keyboard', unitPriceCents: 8999, quantity: 2 });
  assert.equal(inventory.get(keyboard.id).stock, 3);
  assert.equal(inventory.get(mouse.id).stock, 1);
});

test('reserve is all-or-nothing: if one item fails, nothing is taken', () => {
  const { inventory, keyboard, mouse } = shop();
  assert.throws(
    () => inventory.reserve('order-1', [{ productId: keyboard.id, quantity: 1 }, { productId: mouse.id, quantity: 3 }, { productId: 999, quantity: 1 }]),
    (e) => e.status === 409 && e.details.length === 2 && e.details[0].available === 2 && e.details[1].reason === 'not_found'
  );
  assert.equal(inventory.get(keyboard.id).stock, 5);
  assert.equal(inventory.get(mouse.id).stock, 2);
});

test('reserve is idempotent: a retried request does not take stock twice', () => {
  const { inventory, keyboard } = shop();
  const items = [{ productId: keyboard.id, quantity: 2 }];
  assert.equal(inventory.reserve('order-1', items).alreadyReserved, false);
  const retry = inventory.reserve('order-1', items);
  assert.equal(retry.alreadyReserved, true);
  assert.equal(retry.totalCents, 2 * 8999);
  assert.equal(inventory.get(keyboard.id).stock, 3);
});

test('duplicate lines are merged; bad input is rejected', () => {
  const { inventory, keyboard } = shop();
  inventory.reserve('o1', [{ productId: keyboard.id, quantity: 1 }, { productId: String(keyboard.id), quantity: 2 }]);
  assert.equal(inventory.get(keyboard.id).stock, 2);
  for (const bad of [[], 'x', [{ productId: 1, quantity: 0 }], [{ productId: 1, quantity: 100 }], [{ productId: 'abc', quantity: 1 }], [{ productId: 1, quantity: 1.5 }]]) {
    assert.throws(() => inventory.reserve(`bad-${JSON.stringify(bad)}`, bad), status(400));
  }
  assert.throws(() => inventory.reserve('', [{ productId: 1, quantity: 1 }]), status(400));
});

test('release returns stock exactly once; a released order cannot be re-reserved', () => {
  const { inventory, keyboard } = shop();
  inventory.reserve('order-1', [{ productId: keyboard.id, quantity: 4 }]);
  assert.equal(inventory.release('order-1'), true);
  assert.equal(inventory.get(keyboard.id).stock, 5);
  assert.equal(inventory.release('order-1'), false);
  assert.equal(inventory.get(keyboard.id).stock, 5);
  assert.equal(inventory.release('never-existed'), false);
  assert.throws(() => inventory.reserve('order-1', [{ productId: keyboard.id, quantity: 1 }]), status(409));
});

test('recordSale counts once; cancelling after the sale takes it back; early cancel prevents counting', () => {
  const { inventory, keyboard } = shop();
  inventory.reserve('o1', [{ productId: keyboard.id, quantity: 2 }]);
  assert.equal(inventory.recordSale('o1'), true);
  assert.equal(inventory.recordSale('o1'), false); // duplicate event
  assert.equal(inventory.get(keyboard.id).soldCount, 2);
  inventory.release('o1');
  assert.equal(inventory.get(keyboard.id).soldCount, 0);

  inventory.reserve('o2', [{ productId: keyboard.id, quantity: 1 }]);
  inventory.release('o2'); // "cancelled" event arrived BEFORE "created"
  assert.equal(inventory.recordSale('o2'), false);
  assert.equal(inventory.get(keyboard.id).soldCount, 0);
  assert.equal(inventory.recordSale('unknown'), false);
});

test('event bus: subscribers receive an envelope with id, type, time and data', async () => {
  const bus = createMemoryEventBus();
  const received = [];
  await bus.subscribe('order.created', (m) => received.push(m));
  await bus.publish('order.created', { orderId: 'o1' });
  await bus.publish('order.cancelled', { orderId: 'o1' }); // different channel: not delivered
  assert.equal(received.length, 1);
  assert.deepEqual(Object.keys(received[0]).sort(), ['at', 'data', 'id', 'type']);
  assert.deepEqual(received[0].data, { orderId: 'o1' });
  await bus.close();
});
