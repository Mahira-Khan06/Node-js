import { createApp } from './app.js';
import { createOrderService } from './orders.js';
import { createProductClient } from './productClient.js';
import { createRedisEventBus, createMemoryEventBus } from './eventBus.js';

const { JWT_SECRET, INTERNAL_KEY, REDIS_URL, PRODUCT_SERVICE_URL = 'http://localhost:3002', PORT = 3003 } = process.env;
if (!JWT_SECRET || !INTERNAL_KEY) { console.error('JWT_SECRET and INTERNAL_KEY are required'); process.exit(1); }

const bus = REDIS_URL ? await createRedisEventBus(REDIS_URL) : createMemoryEventBus();
if (!REDIS_URL) console.warn('[orders] REDIS_URL not set: events stay inside this process');

const productClient = createProductClient({ baseUrl: PRODUCT_SERVICE_URL, internalKey: INTERNAL_KEY });
const orders = createOrderService({ productClient, bus });

createApp({ orders, jwtSecret: JWT_SECRET }).listen(PORT, () => console.log(`[orders] listening on ${PORT}`));
