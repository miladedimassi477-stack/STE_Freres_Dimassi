import { describe, expect, it } from 'vitest';
import { PurchaseInvoice } from './purchases-api.service';
import {
  filterPurchases,
  fromMillimes,
  parseMillimes,
  sortPurchases,
  toMillimes,
} from './purchases-ordering';

describe('purchase invoice ordering and totals', () => {
  it('keeps unpaid and partial invoices before paid invoices, newest first in each group', () => {
    const invoices = [
      invoice(1, 'PAID', '2026-12-30'),
      invoice(2, 'UNPAID', '2026-12-01'),
      invoice(3, 'PARTIAL', '2026-12-20'),
      invoice(4, 'PAID', '2026-12-31'),
      invoice(5, 'UNPAID', '2026-12-25'),
    ];

    expect(sortPurchases(invoices).map((item) => item.id)).toEqual([5, 3, 2, 4, 1]);
  });

  it('preserves unpaid-first ordering after search and status filters', () => {
    const invoices = [
      invoice(1, 'PAID', '2026-12-30', 'Atelier Alpha'),
      invoice(2, 'PARTIAL', '2026-12-01', 'Atelier Alpha'),
      invoice(3, 'UNPAID', '2026-12-10', 'Atelier Alpha'),
      invoice(4, 'UNPAID', '2026-12-15', 'Autre fournisseur'),
    ];

    expect(filterPurchases(invoices, 'alpha', 'ALL').map((item) => item.id)).toEqual([3, 2, 1]);
    expect(filterPurchases(invoices, '', 'PAID').map((item) => item.id)).toEqual([1]);
  });

  it('sums money using integer millimes', () => {
    const total = fromMillimes([12.125, 0.005, 2.87].reduce(
      (sum, value) => sum + toMillimes(value),
      0,
    ));

    expect(total).toBe(15);
  });

  it('parses decimal input exactly without rejecting valid millime amounts', () => {
    expect(parseMillimes('1.001')).toBe(1001);
    expect(parseMillimes('0.005')).toBe(5);
    expect(parseMillimes('12.5')).toBe(12500);
    expect(parseMillimes('1.0001')).toBeNull();
    expect(parseMillimes('-1')).toBeNull();
  });
});

function invoice(
  id: number,
  status: PurchaseInvoice['status'],
  factureDate: string,
  supplierName = 'Supplier',
): PurchaseInvoice {
  return {
    id,
    supplierName,
    factureDate,
    totalAmount: 100,
    paidAmount: 0,
    remainingAmount: 100,
    status,
    description: null,
    imageUrl: `/api/purchases/${id}/image`,
    payments: [],
    recordedBy: 'Sami',
  };
}
