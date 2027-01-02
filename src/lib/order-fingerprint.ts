import { createHash } from 'crypto';

export const ORDER_TYPES = new Set(['dine_in', 'pickup', 'delivery']);

/** Trim and cap free-text order fields consistently across storage and idempotency checks. */
export function cleanOrderText(value: unknown, max = 120): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value).slice(0, max);
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

export function normalizeOrderQuantity(value: unknown): number {
  const rawQty = Math.floor(Number(value));
  return Number.isFinite(rawQty) ? Math.max(1, Math.min(99, rawQty)) : 1;
}

export function normalizeOrderType(value: unknown): string {
  return typeof value === 'string' && ORDER_TYPES.has(value) ? value : 'pickup';
}

export type OrderFingerprintInput = {
  restaurant_id: string;
  order_type?: string | null;
  table_number?: unknown;
  room_number?: unknown;
  customer_name?: unknown;
  customer_phone?: unknown;
  customer_email?: unknown;
  notes?: unknown;
  items: {
    item_id: string;
    quantity?: unknown;
    notes?: unknown;
  }[];
};

/**
 * Stable fingerprint of the customer-supplied payload (prices are resolved
 * server-side and deliberately excluded). Reusing a client_token with a
 * different payload is rejected instead of returning an unrelated order.
 */
export function orderFingerprint(input: OrderFingerprintInput): string {
  const lines = input.items
    .map(raw => ({
      item_id: String(raw.item_id),
      quantity: normalizeOrderQuantity(raw.quantity),
      notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 200) : '',
    }))
    .sort((a, b) => {
      if (a.item_id !== b.item_id) return a.item_id < b.item_id ? -1 : 1;
      if (a.notes !== b.notes) return a.notes < b.notes ? -1 : 1;
      return a.quantity - b.quantity;
    });

  const canonical = {
    restaurant_id: String(input.restaurant_id),
    order_type: normalizeOrderType(input.order_type),
    table_number: cleanOrderText(input.table_number, 20),
    room_number: cleanOrderText(input.room_number, 20),
    customer_name: cleanOrderText(input.customer_name, 80),
    customer_phone: cleanOrderText(input.customer_phone, 40),
    customer_email: cleanOrderText(input.customer_email, 120),
    notes: cleanOrderText(input.notes, 500),
    items: lines,
  };

  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
