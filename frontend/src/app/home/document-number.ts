export function nextMonthlyDocumentNumber(documentType: string, documentDate: string): string {
  const month = /^(\d{4})-(\d{2})-\d{2}$/.exec(documentDate);
  if (!month) return '';

  const monthKey = `${month[1]}${month[2]}`;
  const storageKey = `billing-document-sequence:${documentType}:${monthKey}`;
  const storedSequence = Number(window.localStorage.getItem(storageKey) ?? 0);
  const sequence =
    Number.isSafeInteger(storedSequence) && storedSequence >= 0 ? storedSequence + 1 : 1;
  window.localStorage.setItem(storageKey, String(sequence));
  return `${monthKey}${String(sequence).padStart(2, '0')}`;
}
