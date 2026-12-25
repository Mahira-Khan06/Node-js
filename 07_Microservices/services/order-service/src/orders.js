import { randomUUID } from 'node:crypto';
import { HttpError } from './errors.js';

export function createMemoryOrderStore() {
  const orders = new Map();
  return {
    save: (order) => { orders.set(order.id, order); return order; },
    get: (id) => orders.get(id) ?? null,
    listByUser: (userId) => [...orders.values()].filter((o) => o.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

function validateItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 20) throw new HttpError(400, 'items must be an array of 1-20 entries');
  for (const item of items) {
    if (!Number.isInteger(Number(item?.productId)) || Number(item.productId) < 1 || !Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw new HttpError(400, 'Each item needs a productId and a quantity from 1 to 99');
    }
  }
  return items.map((i) => ({ productId: Number(i.productId), quantity: i.quantity }));
}

export function createOrderService({ productClient, bus, store = createMemoryOrderStore(), now = () => new Date(), newId = randomUUID, log = console }) {
  return {
    /**
     * Creating an order spans TWO services (this one and product), and there is no shared database transaction.
     * So we use a SAGA: 1) reserve stock in the product service, 2) save the order here.
     * If step 2 fails we run a COMPENSATING action: release the reservation.
     */
    async create(user, rawItems) {
      const items = validateItems(rawItems);
      const orderId = newId();

      const reservation = await productClient.reserve(orderId, items); // 409 / 503 are thrown to the caller; nothing to undo yet

      let order;
      try {
        order = store.save({
          id: orderId,
          userId: user.id,
          status: 'CONFIRMED',
          items: reservation.lines,
          totalCents: reservation.totalCents,
          createdAt: now().toISOString(),
        });
      } catch (err) {
        await productClient.release(orderId).catch((e) => log.error(`COMPENSATION FAILED for ${orderId}: ${e.message}`));
        throw err;
      }

      try {
        await bus.publish('order.created', { orderId, userId: user.id, totalCents: order.totalCents, items: order.items });
      } catch (err) {
        log.error(`Could not publish order.created for ${orderId}: ${err.message}`);
      }
      return order;
    },

    list: (userId) => store.listByUser(userId),

    get(id, user) {
      const order = store.get(id);
      if (!order || (order.userId !== user.id && user.role !== 'admin')) throw new HttpError(404, 'Order not found');
      return order;
    },

    async cancel(id, user) {
      const order = this.get(id, user);
      if (order.status !== 'CONFIRMED') throw new HttpError(409, `A ${order.status} order cannot be cancelled`);
      order.status = 'CANCELLED';
      store.save(order);

      try {
        await bus.publish('order.cancelled', { orderId: id, userId: order.userId });
      } catch (err) {
        // The event could not be sent, so ask the product service directly (release is idempotent)
        log.error(`Could not publish order.cancelled for ${id}: ${err.message}. Releasing stock directly.`);
        await productClient.release(id).catch((e) => log.error(`Stock for ${id} is STILL RESERVED: ${e.message}`));
      }
      return order;
    },
  };
}
