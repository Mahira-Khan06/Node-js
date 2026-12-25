export class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

export function createInventory() {
  const products = new Map();
  const reservations = new Map();
  const counted = new Set();
  let nextId = 1;

  const view = (p) => ({ ...p });

  function normalizeItems(items) {
    if (!Array.isArray(items) || items.length < 1 || items.length > 50) throw new HttpError(400, 'items must be an array of 1-50 entries');
    const merged = new Map();
    for (const item of items) {
      const productId = Number(item?.productId);
      if (!isInt(productId, 1, 1e9) || !isInt(item?.quantity, 1, 99)) throw new HttpError(400, 'Each item needs a productId and a quantity from 1 to 99');
      merged.set(productId, (merged.get(productId) ?? 0) + item.quantity);
    }
    return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
  }

  return {
    create({ name, priceCents, stock }) {
      const errors = [];
      if (typeof name !== 'string' || !name.trim() || name.length > 120) errors.push('name must be 1-120 characters');
      if (!isInt(priceCents, 1, 1e8)) errors.push('priceCents must be a positive integer');
      if (!isInt(stock, 0, 1e6)) errors.push('stock must be a non-negative integer');
      if (errors.length) throw new HttpError(400, 'Validation failed', errors);

      const product = { id: nextId++, name: name.trim(), priceCents, stock, soldCount: 0 };
      products.set(product.id, product);
      return view(product);
    },
    list: () => [...products.values()].map(view),
    get(id) {
      const product = products.get(Number(id));
      if (!product) throw new HttpError(404, 'Product not found');
      return view(product);
    },

    reserve(orderId, items) {
      if (typeof orderId !== 'string' || !orderId || orderId.length > 100) throw new HttpError(400, 'orderId is required');

      const existing = reservations.get(orderId);
      if (existing) {
        if (existing.released) throw new HttpError(409, 'This order was already cancelled');
        return { orderId, lines: existing.lines, totalCents: existing.totalCents, alreadyReserved: true }; // a retry: same answer, no double take
      }

      const wanted = normalizeItems(items);
      const problems = [];
      for (const { productId, quantity } of wanted) {
        const product = products.get(productId);
        if (!product) problems.push({ productId, reason: 'not_found' });
        else if (product.stock < quantity) problems.push({ productId, reason: 'insufficient_stock', requested: quantity, available: product.stock });
      }
      if (problems.length) throw new HttpError(409, 'Cannot reserve the requested items', problems); // nothing was changed

      const lines = wanted.map(({ productId, quantity }) => {
        const product = products.get(productId);
        product.stock -= quantity;
        return { productId, name: product.name, unitPriceCents: product.priceCents, quantity };
      });
      const totalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
      reservations.set(orderId, { items: wanted, lines, totalCents, released: false });
      return { orderId, lines, totalCents, alreadyReserved: false };
    },

    release(orderId) {
      const reservation = reservations.get(orderId);
      if (!reservation || reservation.released) return false;
      for (const { productId, quantity } of reservation.items) products.get(productId).stock += quantity;
      reservation.released = true;
      if (counted.delete(orderId)) for (const { productId, quantity } of reservation.items) products.get(productId).soldCount -= quantity;
      return true;
    },

    recordSale(orderId) {
      const reservation = reservations.get(orderId);
      if (!reservation || reservation.released || counted.has(orderId)) return false;
      counted.add(orderId);
      for (const { productId, quantity } of reservation.items) products.get(productId).soldCount += quantity;
      return true;
    },
  };
}
