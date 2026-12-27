import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { COMPANY_BILLING_DEFAULTS } from '../company-billing-defaults';
import { CLIENT_BILLING_DEFAULTS } from '../client-billing-defaults';
import { amountToFrenchWords } from '../amount-to-words';
import { IsuzuApi, IsuzuVehicle } from '../isuzu/isuzu-api.service';
import { printReport } from '../report-export';
import { nextMonthlyDocumentNumber } from '../document-number';
import { CarrossageCertificate } from './carrossage-certificate';
import type {
  CarrossageDraft,
  CarrossageFieldDefinition,
  CarrossageSafetyDefinition,
  CarrossageSafetyField,
  CarrossageSectionDefinition,
  CarrossageTextField,
} from './carrossage-certificate';

type DocumentType = 'DEVIS' | 'BON_DE_LIVRAISON' | 'FACTURE' | 'CAROSSAGE';
type ClientSource = 'ISUZU' | 'OTHER';

type BillingLineField =
  | 'reference'
  | 'description'
  | 'quantity'
  | 'unit'
  | 'unitPrice'
  | 'deliveryDriver'
  | 'deliveredOn'
  | 'paidOn'
  | 'checkNumber'
  | 'bankName';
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
  | 'clientFax'
  | 'clientEmail'
  | 'preparedBy'
  | 'fodecRate'
  | 'vatRate'
  | 'notes';

interface BillingLine {
  reference: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  deliveryDriver: string;
  deliveredOn: string;
  paidOn: string;
  checkNumber: string;
  bankName: string;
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
  clientFax: string;
  clientEmail: string;
  preparedBy: string;
  fodecRate: string;
  vatRate: string;
  notes: string;
  lines: BillingLine[];
}

@Component({
  selector: 'app-billing',
  imports: [CarrossageCertificate],
  styleUrl: './billing.css',
  templateUrl: './billing.html',
})
export class Billing {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly isuzuApi = inject(IsuzuApi);
  private vehicleOptionsLoaded = false;
  protected readonly companyName = 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE';
  protected readonly companyBilling = COMPANY_BILLING_DEFAULTS;
  protected readonly clientSource = signal<ClientSource>('OTHER');
  protected readonly draft = signal<BillingDraft>(this.createDraft());
  protected readonly carrossageDraft = signal<CarrossageDraft>(this.createCarrossageDraft());
  protected readonly isuzuVehicles = signal<IsuzuVehicle[]>([]);
  protected readonly vehicleOptionsLoading = signal(false);
  protected readonly vehicleOptionsError = signal('');
  protected readonly carrossageSections: CarrossageSectionDefinition[] = [
    {
      titleFr: '1. CARROSSIER',
      titleAr: 'صانع الهيكل',
      rows: [
        {
          left: { name: 'builderName', labelFr: 'Raison sociale', labelAr: 'الشركة' },
          right: { name: 'builderAddress', labelFr: 'Adresse', labelAr: 'العنوان' },
        },
        {
          left: { name: 'builderTaxId', labelFr: 'Matricule fiscal', labelAr: 'المعرف الجبائي' },
          right: { name: 'builderPhone', labelFr: 'Téléphone', labelAr: 'الهاتف' },
        },
        {
          left: {
            name: 'authorizationReference',
            labelFr: 'Référence d’autorisation',
            labelAr: 'مرجع الترخيص',
          },
          right: {
            name: 'chassisInspectionNumber',
            labelFr: 'N° PV de réception du châssis',
            labelAr: 'عدد محضر قبول القاعدة',
          },
        },
      ],
    },
    {
      titleFr: '2. PROPRIÉTAIRE DU VÉHICULE',
      titleAr: 'الحريف',
      rows: [
        {
          left: { name: 'ownerName', labelFr: 'Nom / Raison sociale', labelAr: 'الاسم' },
          right: {
            name: 'ownerIdentity',
            labelFr: 'CIN / Matricule fiscal',
            labelAr: 'ب.ت.و / المعرف الجبائي',
          },
        },
        {
          left: { name: 'ownerAddress', labelFr: 'Adresse', labelAr: 'العنوان' },
          right: { name: 'ownerPhone', labelFr: 'Téléphone', labelAr: 'الهاتف' },
        },
      ],
    },
    {
      titleFr: '3. VÉHICULE (CHÂSSIS)',
      titleAr: 'الشاحنة',
      rows: [
        {
          left: { name: 'vehicleBrand', labelFr: 'Marque', labelAr: 'العلامة' },
          right: { name: 'vehicleModel', labelFr: 'Type / modèle', labelAr: 'النوع' },
        },
        {
          left: {
            name: 'registrationNumber',
            labelFr: 'N° d’immatriculation',
            labelAr: 'رقم التسجيل',
          },
          right: { name: 'chassisNumber', labelFr: 'N° de châssis (VIN)', labelAr: 'رقم الهيكل' },
        },
        {
          left: { name: 'vehicleGenre', labelFr: 'Genre', labelAr: 'الصنف' },
          right: {
            name: 'firstRegistrationDate',
            labelFr: '1re mise en circulation',
            labelAr: 'أول إذن بالجوالن',
            type: 'date',
          },
        },
        {
          left: {
            name: 'grossWeightKg',
            labelFr: 'PTAC (kg)',
            labelAr: 'الوزن الجملي',
            type: 'number',
          },
          right: {
            name: 'wheelbaseMm',
            labelFr: 'Empattement (mm)',
            labelAr: 'قاعدة العجلات',
            type: 'number',
          },
        },
      ],
    },
    {
      titleFr: '4. CARROSSERIE : PLATEAU',
      titleAr: 'الصندوق المسطح',
      rows: [
        {
          left: { name: 'bodyMaterials', labelFr: 'Matériaux', labelAr: 'المواد' },
          right: {
            name: 'sideboardHeightMm',
            labelFr: 'Hauteur des ridelles (mm)',
            labelAr: 'ارتفاع الحواجز',
            type: 'number',
          },
        },
        {
          left: {
            name: 'usefulLengthMm',
            labelFr: 'Longueur utile (mm)',
            labelAr: 'الطول الداخلي',
            type: 'number',
          },
          right: {
            name: 'usefulWidthMm',
            labelFr: 'Largeur utile (mm)',
            labelAr: 'العرض الداخلي',
            type: 'number',
          },
        },
        {
          left: {
            name: 'overallLengthMm',
            labelFr: 'Longueur hors tout (mm)',
            labelAr: 'الطول الجملي',
            type: 'number',
          },
          right: {
            name: 'overallWidthMm',
            labelFr: 'Largeur hors tout (mm)',
            labelAr: 'العرض الأقصى',
            type: 'number',
          },
        },
        {
          left: {
            name: 'overallHeightMm',
            labelFr: 'Hauteur hors tout (mm)',
            labelAr: 'الارتفاع الجملي',
            type: 'number',
          },
          right: {
            name: 'rearOverhangMm',
            labelFr: 'Porte-à-faux arrière (mm)',
            labelAr: 'البروز الخلفي',
            type: 'number',
          },
        },
        {
          left: {
            name: 'bodyEmptyWeightKg',
            labelFr: 'Poids à vide carrossé (kg)',
            labelAr: 'الوزن الفارغ',
            type: 'number',
          },
          right: {
            name: 'assemblyDate',
            labelFr: 'Date de montage',
            labelAr: 'تاريخ التركيب',
            type: 'date',
          },
        },
        {
          left: {
            name: 'frontAxleWeightKg',
            labelFr: 'Poids à vide essieu avant (kg)',
            labelAr: 'المغزل الأمامي',
            type: 'number',
          },
          right: {
            name: 'rearAxleWeightKg',
            labelFr: 'Poids à vide essieu arrière (kg)',
            labelAr: 'المغزل الخلفي',
            type: 'number',
          },
        },
        {
          left: {
            name: 'payloadKg',
            labelFr: 'Charge utile (kg)',
            labelAr: 'الحمولة النافعة',
            type: 'number',
          },
          right: {
            name: 'additionalEquipment',
            labelFr: 'Équipement complémentaire',
            labelAr: 'تجهيزات إضافية',
            multiline: true,
          },
        },
        {
          left: {
            name: 'observations',
            labelFr: 'Observations',
            labelAr: 'ملاحظات',
            multiline: true,
          },
          right: {
            name: 'bodySerialNumber',
            labelFr: 'Numéro de série du plateau',
            labelAr: 'رقم الصندوق',
          },
        },
      ],
    },
  ];
  protected readonly carrossageSafetyItems: CarrossageSafetyDefinition[] = [
    { name: 'frontRearBumpers', labelFr: 'Pare-chocs avant et arrière' },
    { name: 'lateralProtections', labelFr: 'Protections latérales' },
    { name: 'markerLights', labelFr: 'Feux de gabarit (largeur > 2,10 m)' },
    { name: 'rearLights', labelFr: 'Feux arrière et signalisation' },
    { name: 'rearReflectors', labelFr: 'Dispositifs réfléchissants arrière' },
    {
      name: 'orangeSideReflectors',
      labelFr: 'Réflecteurs latéraux orange (longueur > 6 m)',
    },
  ];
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
      case 'CAROSSAGE':
        return 'CERTIFICAT DE MONTAGE DE CARROSSERIE';
      default:
        return 'DEVIS';
    }
  });
  protected readonly amountToFrenchWords = amountToFrenchWords;

  protected setDocumentType(event: Event): void {
    const value = this.eventValue(event);
    if (
      value === 'DEVIS' ||
      value === 'BON_DE_LIVRAISON' ||
      value === 'FACTURE' ||
      value === 'CAROSSAGE'
    ) {
      this.draft.update((draft) => ({
        ...draft,
        documentType: value,
        documentNumber: nextMonthlyDocumentNumber(value, draft.documentDate),
      }));
      if (value === 'CAROSSAGE' && !this.vehicleOptionsLoaded) {
        void this.loadVehicleOptions();
      }
    }
  }

  protected setClientSource(event: Event): void {
    const value = this.eventValue(event);
    if (value !== 'ISUZU' && value !== 'OTHER') return;
    this.clientSource.set(value);
    const client = value === 'ISUZU'
      ? CLIENT_BILLING_DEFAULTS
      : {
          clientCode: '',
          clientName: '',
          clientTaxId: '',
          clientAddress: '',
          clientPostalCode: '',
          clientCity: '',
          clientCountry: '',
          clientPhone: '',
          clientFax: '',
          clientEmail: '',
        };
    this.draft.update((draft) => ({ ...draft, ...client }));
  }

  protected updateField(field: BillingField, event: Event): void {
    const value = this.eventValue(event);
    this.draft.update((draft) => {
      if (field === 'documentDate') {
        return {
          ...draft,
          documentDate: value,
          documentNumber: nextMonthlyDocumentNumber(draft.documentType, value),
        };
      }
      return { ...draft, [field]: value };
    });
  }

  protected updateCarrossageField(field: CarrossageTextField, event: Event): void {
    const value = this.eventValue(event);
    this.carrossageDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateCarrossageSafety(field: CarrossageSafetyField, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      throw new Error('The carrossage safety control is not an input.');
    }
    this.carrossageDraft.update((draft) => ({
      ...draft,
      safetyEquipment: { ...draft.safetyEquipment, [field]: target.checked },
    }));
  }

  protected selectCarrossageVehicle(event: Event): void {
    const vehicleId = this.eventValue(event);
    const vehicle = this.isuzuVehicles().find((candidate) => String(candidate.id) === vehicleId);
    this.carrossageDraft.update((draft) => ({
      ...draft,
      linkedVehicleId: vehicle ? vehicleId : '',
      ...(vehicle
        ? {
            vehicleBrand: 'ISUZU',
            vehicleModel: vehicle.vehicleType || vehicle.description || '',
            chassisNumber: vehicle.reference,
          }
        : {}),
    }));
  }

  protected retryLoadIsuzuVehicles(): void {
    void this.loadVehicleOptions();
  }

  private async loadVehicleOptions(): Promise<void> {
    if (this.vehicleOptionsLoading() || this.vehicleOptionsLoaded) return;
    this.vehicleOptionsLoading.set(true);
    this.vehicleOptionsError.set('');

    try {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const from = `${year}-${month}-01`;
      const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();
      const to = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
      const dashboard = await this.isuzuApi.getDashboard(from, to);
      this.isuzuVehicles.set(dashboard.vehicles);
      this.vehicleOptionsLoaded = true;
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse) {
        this.vehicleOptionsError.set(
          error.status === 0
            ? 'Impossible de joindre le serveur ISUZU. Vous pouvez saisir les informations du véhicule manuellement.'
            : `Les produits ISUZU n’ont pas pu être chargés (HTTP ${error.status}). Vous pouvez saisir les informations manuellement.`,
        );
      } else {
        this.vehicleOptionsError.set(
          'Une erreur inattendue a empêché le chargement des produits ISUZU. Vous pouvez saisir les informations manuellement.',
        );
      }
    } finally {
      this.vehicleOptionsLoading.set(false);
    }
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
    const selector =
      this.draft().documentType === 'CAROSSAGE'
        ? '#carrossage-print-sheet'
        : '#billing-print-sheet';
    printReport(selector);
  }

  protected printBlankDocument(documentType: DocumentType): void {
    const originalDraft = this.draft();
    const restoreDraft = (): void => {
      this.draft.set(originalDraft);
      this.changeDetector.detectChanges();
    };
    const restoreAfterPrint = (): void => restoreDraft();

    this.draft.set({
      ...originalDraft,
      documentType,
      documentNumber: '',
      documentDate: '',
      clientCode: '',
      clientName: '',
      clientTaxId: '',
      clientAddress: '',
      clientPostalCode: '',
      clientCity: '',
      clientCountry: '',
      clientPhone: '',
      clientFax: '',
      clientEmail: '',
      preparedBy: '',
      notes: '',
      lines: [],
    });
    this.changeDetector.detectChanges();
    window.addEventListener('afterprint', restoreAfterPrint, { once: true });
    try {
      printReport('#billing-print-sheet');
    } catch (error: unknown) {
      window.removeEventListener('afterprint', restoreAfterPrint);
      restoreDraft();
      throw error;
    }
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

  protected lineFodec(line: BillingLine): string {
    const fodecRate = this.number(this.draft().fodecRate);
    const vatRate = this.number(this.draft().vatRate);
    const taxMultiplier = (1 + fodecRate / 100) * (1 + vatRate / 100);
    const totalHt = this.number(line.quantity) * this.number(line.unitPrice) / taxMultiplier;
    return this.formatAmount(this.round(totalHt * (fodecRate / 100)));
  }

  protected linePriceTtc(line: BillingLine): string {
    return this.formatAmount(this.number(line.unitPrice));
  }

  protected formatDate(value: string): string {
    if (!value) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return value;
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(
      new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12),
    );
  }

  private createCarrossageDraft(): CarrossageDraft {
    return {
      linkedVehicleId: '',
      builderName: this.companyName,
      builderAddress: this.companyBilling.sellerAddress,
      builderTaxId: this.companyBilling.sellerTaxId,
      builderPhone: this.companyBilling.sellerPhone,
      authorizationReference: '',
      chassisInspectionNumber: '',
      ownerName: '',
      ownerIdentity: '',
      ownerAddress: '',
      ownerPhone: '',
      vehicleBrand: 'ISUZU',
      vehicleModel: '',
      registrationNumber: '',
      chassisNumber: '',
      vehicleGenre: '',
      firstRegistrationDate: '',
      grossWeightKg: '',
      wheelbaseMm: '',
      bodyMaterials: '',
      sideboardHeightMm: '',
      usefulLengthMm: '',
      usefulWidthMm: '',
      overallLengthMm: '',
      overallWidthMm: '',
      overallHeightMm: '',
      rearOverhangMm: '',
      bodyEmptyWeightKg: '',
      assemblyDate: '',
      frontAxleWeightKg: '',
      rearAxleWeightKg: '',
      payloadKg: '',
      additionalEquipment: '',
      observations: '',
      bodySerialNumber: '',
      safetyEquipment: {
        frontRearBumpers: false,
        markerLights: false,
        rearReflectors: false,
        lateralProtections: false,
        rearLights: false,
        orangeSideReflectors: false,
      },
      signatureCity: '',
      signedDate: '',
      responsibleNameTitle: '',
    };
  }

  private createDraft(): BillingDraft {
    const documentDate = this.today();
    const documentType: DocumentType = 'DEVIS';
    return {
      documentType,
      documentNumber: nextMonthlyDocumentNumber(documentType, documentDate),
      documentDate,
      clientCode: '',
      clientName: '',
      clientTaxId: '',
      clientAddress: '',
      clientPostalCode: '',
      clientCity: '',
      clientCountry: '',
      clientPhone: '',
      clientFax: '',
      clientEmail: '',
      preparedBy: '',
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
      deliveryDriver: '',
      deliveredOn: '',
      paidOn: '',
      checkNumber: '',
      bankName: '',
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

}
