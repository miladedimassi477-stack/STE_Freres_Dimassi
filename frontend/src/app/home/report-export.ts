export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

export function downloadCsv<T>(filename: string, rows: T[], columns: CsvColumn<T>[]): void {
  const escape = (value: string | number | boolean | null | undefined): string => {
    const text = value == null ? '' : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };
  const content = [
    columns.map((column) => escape(column.header)).join(','),
    ...rows.map((row) => columns.map((column) => escape(column.value(row))).join(',')),
  ].join('\r\n');
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function printReport(selector: string, fitOnePage = false): void {
  const target = document.querySelector(selector);
  if (!(target instanceof HTMLElement)) {
    throw new Error(`Printable report element was not found: ${selector}`);
  }
  target.classList.add('print-report-active');
  document.body.classList.add('print-report-mode');
  if (fitOnePage) {
    const scale = Math.min(1, 720 / target.scrollHeight);
    target.style.setProperty('--print-report-scale', String(scale));
  }
  window.addEventListener(
    'afterprint',
    () => {
      target.classList.remove('print-report-active');
      document.body.classList.remove('print-report-mode');
      target.style.removeProperty('--print-report-scale');
    },
    { once: true },
  );
  window.print();
}
