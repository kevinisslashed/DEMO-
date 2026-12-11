import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDeliveryFee,
  calculateMarginPercent,
  calculateOrderTotals,
  canTransitionOrderStatus,
  formatBdt,
  normalizeBdPhone,
  validateBdPhone,
  validatePaymentInput,
} from './commerce';

test('normalizes and validates Bangladesh phone numbers', () => {
  assert.equal(normalizeBdPhone('+880 1711-223344'), '01711223344');
  assert.equal(normalizeBdPhone('8801812345678'), '01812345678');
  assert.equal(validateBdPhone('01711223344'), true);
  assert.equal(validateBdPhone('+8801911223344'), true);
  assert.equal(validateBdPhone('01111223344'), false);
  assert.equal(validateBdPhone('017112233'), false);
});

test('calculates Dhaka vs outside Dhaka delivery fees and free shipping threshold', () => {
  assert.equal(calculateDeliveryFee('Dhaka', 2500), 60);
  assert.equal(calculateDeliveryFee('Chattogram', 2500), 120);
  assert.equal(calculateDeliveryFee('Dhaka', 5000), 0);
  assert.equal(calculateDeliveryFee('Sylhet', 6400), 0);
  assert.equal(calculateDeliveryFee('Dhaka', 0), 0);
});

test('computes order totals and dropshipping profit accurately', () => {
  const totals = calculateOrderTotals(
    [
      { unitPriceBdt: 2400, unitCostBdt: 1450, quantity: 1 },
      { unitPriceBdt: 1200, unitCostBdt: 700, quantity: 2 },
    ],
    'Chattogram',
  );
  assert.equal(totals.subtotalBdt, 4800);
  assert.equal(totals.deliveryFeeBdt, 120);
  assert.equal(totals.totalBdt, 4920);
  assert.equal(totals.totalCostBdt, 2850);
  assert.equal(totals.estimatedProfitBdt, 1950);
});

test('validates bKash, Nagad, and COD payment payloads', () => {
  assert.deepEqual(validatePaymentInput('COD', '', ''), { valid: true });
  assert.equal(validatePaymentInput('bKash', '01712345678', 'BL94K82MX1').valid, true);
  assert.equal(validatePaymentInput('Nagad', '01212345678', '71298344').valid, false);
  assert.equal(validatePaymentInput('bKash', '01712345678', '123').valid, false);
});

test('formats BDT currency and margin percentages', () => {
  assert.equal(formatBdt(12450), '৳12,450');
  assert.equal(calculateMarginPercent(4000, 2400), 40);
});

test('enforces valid order status lifecycle transitions', () => {
  assert.equal(canTransitionOrderStatus('pending', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('pending', 'delivered'), false);
  assert.equal(canTransitionOrderStatus('confirmed', 'dispatched'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled'), false);
});
