import { PurchaseInvoice } from './purchases-api.service';

export function sortPurchases(invoices: PurchaseInvoice[]): PurchaseInvoice[] {
  return [...invoices].sort((first, second) => {
    const paidOrder = Number(first.status === 'PAID') - Number(second.status === 'PAID');
    if (paidOrder !== 0) return paidOrder;
    const dateOrder = (second.factureDate ?? '').localeCompare(first.factureDate ?? '');
    return dateOrder || second.id - first.id;
  });
}

export function filterPurchases(
  invoices: PurchaseInvoice[],
  query: string,
  status: 'ALL' | PurchaseInvoice['status'],
): PurchaseInvoice[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return sortPurchases(invoices).filter((invoice) => {
    if (status !== 'ALL' && invoice.status !== status) return false;
    if (!normalizedQuery) return true;
    return [invoice.supplierName, invoice.description, invoice.factureDate]
      .some((value) => value?.toLocaleLowerCase().includes(normalizedQuery));
  });
}

export function toMillimes(amount: number): number {
  return Math.round(amount * 1000);
}

export function parseMillimes(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!match) return null;

  const millimes = BigInt(match[1]) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0'));
  return millimes <= 9_999_999_999_999n ? Number(millimes) : null;
}

export function fromMillimes(amount: number): number {
  return amount / 1000;
}
