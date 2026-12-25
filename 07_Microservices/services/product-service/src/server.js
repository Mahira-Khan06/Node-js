import { createApp } from './app.js';
import { createInventory } from './inventory.js';
import { createRedisEventBus } from './eventBus.js';

const { JWT_SECRET, INTERNAL_KEY, REDIS_URL, PORT = 3002 } = process.env;
if (!JWT_SECRET || !INTERNAL_KEY) { console.error('JWT_SECRET and INTERNAL_KEY are required'); process.exit(1); }

const inventory = createInventory();
for (const p of [
  { name: 'Mechanical Keyboard', priceCents: 8999, stock: 25 },
  { name: 'Wireless Mouse', priceCents: 2999, stock: 60 },
  { name: 'Laptop Stand', priceCents: 3500, stock: 1 },
]) inventory.create(p);

if (REDIS_URL) {
  const bus = await createRedisEventBus(REDIS_URL);
  await bus.subscribe('order.created', ({ data }) => {
    if (inventory.recordSale(data.orderId)) console.log(`[product] counted sale for order ${data.orderId}`);
  });
  await bus.subscribe('order.cancelled', ({ data }) => {
    if (inventory.release(data.orderId)) console.log(`[product] released stock for cancelled order ${data.orderId}`);
  });
  console.log('[product] subscribed to order events');
} else {
  console.warn('[product] REDIS_URL not set: order events will not be received');
}

createApp({ inventory, jwtSecret: JWT_SECRET, internalKey: INTERNAL_KEY }).listen(PORT, () => console.log(`[product] listening on ${PORT}`));
