import { Component, computed, signal } from '@angular/core';
import { COMPANY_BILLING_DEFAULTS } from '../company-billing-defaults';
import { amountToFrenchWords } from '../amount-to-words';
import { printReport } from '../report-export';

type DocumentType = 'DEVIS' | 'BON_DE_LIVRAISON' | 'FACTURE';
type BillingLineField = 'reference' | 'description' | 'quantity' | 'unit' | 'unitPrice';
type BillingField =
  | 'documentType'
  | 'documentNumber'
  | 'documentDate'
  | 'clientCode'
  | 'clientName'
  | 'clientTaxId'
  | 'clientAddress'
  | 'clientPostalCode'
  | 'clientCity'
  | 'clientCountry'
  | 'clientPhone'
  | 'clientEmail'
  | 'fodecRate'
  | 'vatRate'
  | 'notes';

interface BillingLine {
  reference: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

interface BillingDraft {
  documentType: DocumentType;
  documentNumber: string;
  documentDate: string;
  clientCode: string;
  clientName: string;
  clientTaxId: string;
  clientAddress: string;
  clientPostalCode: string;
  clientCity: string;
  clientCountry: string;
  clientPhone: string;
  clientEmail: string;
  fodecRate: string;
  vatRate: string;
  notes: string;
  lines: BillingLine[];
}

@Component({
  selector: 'app-billing',
  styleUrl: './billing.css',
  templateUrl: './billing.html',
})
export class Billing {
  protected readonly companyName = 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE';
  protected readonly companyBilling = COMPANY_BILLING_DEFAULTS;
  protected readonly draft = signal<BillingDraft>(this.createDraft());
  protected readonly totals = computed(() => {
    const draft = this.draft();
    const fodecRate = this.number(draft.fodecRate);
    const vatRate = this.number(draft.vatRate);
    const taxMultiplier = (1 + fodecRate / 100) * (1 + vatRate / 100);
    const totalHt = this.round(
      draft.lines.reduce((sum, line) => {
        const unitPriceTtc = this.number(line.unitPrice);
        const unitPriceHt = unitPriceTtc / taxMultiplier;
        return sum + this.number(line.quantity) * unitPriceHt;
      }, 0),
    );
    const fodec = this.round(totalHt * (fodecRate / 100));
    const totalHtva = this.round(totalHt + fodec);
    const vat = this.round(totalHtva * (vatRate / 100));
    const totalTtc = this.round(
      draft.lines.reduce(
        (sum, line) => sum + this.number(line.quantity) * this.number(line.unitPrice),
        0,
      ),
    );

    return {
      totalHt,
      fodec,
      totalHtva,
      vat,
      totalTtc,
    };
  });
  protected readonly documentTitle = computed(() => {
    switch (this.draft().documentType) {
      case 'BON_DE_LIVRAISON':
        return 'BON DE LIVRAISON';
      case 'FACTURE':
        return 'FACTURE';
      default:
        return 'DEVIS';
    }
  });
  protected readonly amountToFrenchWords = amountToFrenchWords;

  protected setDocumentType(event: Event): void {
    const value = this.eventValue(event);
    if (value === 'DEVIS' || value === 'BON_DE_LIVRAISON' || value === 'FACTURE') {
      this.draft.update((draft) => ({
        ...draft,
        documentType: value,
        documentNumber: this.nextDocumentNumber(value, draft.documentDate),
      }));
    }
  }

  protected updateField(field: BillingField, event: Event): void {
    const value = this.eventValue(event);
    this.draft.update((draft) => {
      if (field === 'documentDate') {
        return {
          ...draft,
          documentDate: value,
          documentNumber: this.nextDocumentNumber(draft.documentType, value),
        };
      }
      return { ...draft, [field]: value };
    });
  }

  protected updateLine(index: number, field: BillingLineField, event: Event): void {
    const value = this.eventValue(event);
    this.draft.update((draft) => ({
      ...draft,
      lines: draft.lines.map((line, lineIndex) =>
        lineIndex === index ? { ...line, [field]: value } : line,
      ),
    }));
  }

  protected addLine(): void {
    this.draft.update((draft) => ({
      ...draft,
      lines: [...draft.lines, this.createLine()],
    }));
  }

  protected removeLine(index: number): void {
    this.draft.update((draft) => ({
      ...draft,
      lines: draft.lines.length > 1 ? draft.lines.filter((_, lineIndex) => lineIndex !== index) : draft.lines,
    }));
  }

  protected printDocument(): void {
    printReport('#billing-print-sheet');
  }

  protected formatAmount(value: number): string {
    return new Intl.NumberFormat('fr-TN', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(value);
  }

  protected lineUnitPrice(line: BillingLine): string {
    const fodecRate = this.number(this.draft().fodecRate);
    const vatRate = this.number(this.draft().vatRate);
    const taxMultiplier = (1 + fodecRate / 100) * (1 + vatRate / 100);
    return this.formatAmount(this.number(line.unitPrice) / taxMultiplier);
  }

  protected lineTotal(line: BillingLine): string {
    const fodecRate = this.number(this.draft().fodecRate);
    const vatRate = this.number(this.draft().vatRate);
    const taxMultiplier = (1 + fodecRate / 100) * (1 + vatRate / 100);
    const unitPriceHt = this.number(line.unitPrice) / taxMultiplier;
    return this.formatAmount(this.round(this.number(line.quantity) * unitPriceHt));
  }

  protected formatDate(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return value;
    return new Intl.DateTimeFormat('fr-FR').format(
      new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12),
    );
  }

  private createDraft(): BillingDraft {
    const documentDate = this.today();
    const documentType: DocumentType = 'DEVIS';
    return {
      documentType,
      documentNumber: this.nextDocumentNumber(documentType, documentDate),
      documentDate,
      clientCode: '',
      clientName: '',
      clientTaxId: '',
      clientAddress: '',
      clientPostalCode: '',
      clientCity: '',
      clientCountry: '',
      clientPhone: '',
      clientEmail: '',
      fodecRate: '1',
      vatRate: '19',
      notes: '',
      lines: [this.createLine()],
    };
  }

  private createLine(): BillingLine {
    return {
      reference: '',
      description: '',
      quantity: '1',
      unit: 'Espèce',
      unitPrice: '',
    };
  }

  private number(value: string): number {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  }

  private round(value: number): number {
    return Math.round((value + Number.EPSILON) * 1000) / 1000;
  }

  private eventValue(event: Event): string {
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
    ) {
      return target.value;
    }
    throw new Error('The billing field event target is not a form control.');
  }

  private today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  private nextDocumentNumber(documentType: DocumentType, documentDate: string): string {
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
}
