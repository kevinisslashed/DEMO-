import type { OrderStatus, PaymentMethod } from '../types';

export const FREE_SHIPPING_THRESHOLD_BDT = 5000;
export const DHAKA_DELIVERY_FEE_BDT = 60;
export const OUTSIDE_DHAKA_DELIVERY_FEE_BDT = 120;

export const BD_DISTRICTS: string[] = [
  'Dhaka',
  'Chattogram',
  'Gazipur',
  'Narayanganj',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Cumilla',
  'Rangpur',
  'Mymensingh',
  'Barishal',
  'Bogura',
  'Cox\'s Bazar',
  'Jessore',
  'Savar',
];

export function formatBdt(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

export function normalizeBdPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+880')) {
    return `0${cleaned.slice(4)}`;
  }
  if (cleaned.startsWith('880') && cleaned.length === 13) {
    return `0${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function validateBdPhone(raw: string): boolean {
  const normalized = normalizeBdPhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function calculateDeliveryFee(district: string, subtotalBdt: number): number {
  if (subtotalBdt <= 0) return 0;
  if (subtotalBdt >= FREE_SHIPPING_THRESHOLD_BDT) return 0;
  const normalized = district.trim().toLowerCase();
  if (normalized === 'dhaka') {
    return DHAKA_DELIVERY_FEE_BDT;
  }
  return OUTSIDE_DHAKA_DELIVERY_FEE_BDT;
}

export interface PricedLineItem {
  unitPriceBdt: number;
  unitCostBdt: number;
  quantity: number;
}

export interface OrderTotals {
  subtotalBdt: number;
  deliveryFeeBdt: number;
  totalBdt: number;
  totalCostBdt: number;
  estimatedProfitBdt: number;
}

export function calculateOrderTotals(
  items: PricedLineItem[],
  district: string,
): OrderTotals {
  const subtotalBdt = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.unitPriceBdt)) * Math.max(0, Math.round(item.quantity)),
    0,
  );
  const totalCostBdt = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.unitCostBdt)) * Math.max(0, Math.round(item.quantity)),
    0,
  );
  const deliveryFeeBdt = calculateDeliveryFee(district, subtotalBdt);
  const totalBdt = subtotalBdt + deliveryFeeBdt;
  const estimatedProfitBdt = subtotalBdt - totalCostBdt;
  return {
    subtotalBdt,
    deliveryFeeBdt,
    totalBdt,
    totalCostBdt,
    estimatedProfitBdt,
  };
}

export function validatePaymentInput(
  method: PaymentMethod,
  senderNumber: string,
  trxId: string,
): { valid: boolean; error?: string } {
  if (method === 'COD') {
    return { valid: true };
  }
  if (!validateBdPhone(senderNumber)) {
    return {
      valid: false,
      error: `Enter a valid ${method} Bangladesh mobile number (e.g. 017XXXXXXXX).`,
    };
  }
  const cleanTrx = trxId.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,16}$/.test(cleanTrx)) {
    return {
      valid: false,
      error: `Enter a valid ${method} Transaction ID (6–16 letters or digits).`,
    };
  }
  return { valid: true };
}

export function calculateMarginPercent(priceBdt: number, costBdt: number): number {
  if (priceBdt <= 0) return 0;
  return Math.round(((priceBdt - costBdt) / priceBdt) * 1000) / 10;
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['dispatched', 'shipped', 'cancelled'],
  dispatched: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
