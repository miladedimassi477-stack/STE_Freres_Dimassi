import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  calculateCarrossage,
  DEFAULT_CARROSSAGE_DRAFT,
  formatCarrossageLength,
  formatCarrossageWeight,
  parseCarrossageNumber,
  type CarrossageDraft,
} from './carrossage-calculations';
import { CLIENT_BILLING_DEFAULTS } from '../client-billing-defaults';
import {
  CarrossageApi,
  type CarrossageBuilderSettings,
  type CarrossageListItem,
  type CarrossageRecord,
} from './carrossage-api.service';

type FieldName = keyof CarrossageDraft;
type FieldKind = 'text' | 'number' | 'date' | 'textarea' | 'select';

interface CarrossageField {
  name: FieldName;
  label: string;
  kind: FieldKind;
  unit: string;
  help: string;
  options?: string[];
  wide?: boolean;
}

const field = (
  name: FieldName,
  label: string,
  kind: FieldKind,
  unit: string,
  help: string,
  options?: string[],
  wide = false,
): CarrossageField => ({ name, label, kind, unit, help, options, wide });

@Component({
  selector: 'app-carrossage',
  imports: [],
  styleUrl: './carrossage.css',
  templateUrl: './carrossage.html',
})
export class Carrossage implements OnInit {
  private readonly api = inject(CarrossageApi);
  private readonly changeDetector = inject(ChangeDetectorRef);

  protected readonly steps = [
    'Carrossier & client',
    'Véhicule',
    'Dimensions',
    'Poids',
    'Aperçu & impression',
  ];
  protected readonly commercialClientSuggestion = CLIENT_BILLING_DEFAULTS.clientName;
  protected readonly stepFields: CarrossageField[][] = [
    [
      field('builderName', 'Nom du carrossier', 'text', '', 'Nom légal du carrossier indiqué sur le certificat.', undefined, true),
      field('builderAddress', 'Adresse', 'text', '', 'Adresse du siège ou de l’atelier du carrossier.', undefined, true),
      field('ownerName', 'Propriétaire', 'text', '', 'Nom complet du propriétaire ; les caractères arabes sont acceptés.', undefined, true),
      field('bodyType', 'Type de carrosserie', 'text', '', 'Désignation de la carrosserie montée.', undefined, true),
    ],
    [
      field('genre', 'Genre', 'text', '', 'Genre inscrit sur le certificat d’immatriculation.'),
      field('brand', 'Marque', 'text', '', 'Marque constructeur du véhicule.'),
      field('vehicleType', 'Type', 'text', '', 'Type ou variante figurant sur les documents du véhicule.'),
      field('vin', 'N° VIN / châssis', 'text', '', 'Recopiez le numéro frappé sur le châssis.'),
      field('registration', 'Immatriculation', 'text', '', 'Immatriculation du véhicule, si elle est disponible.'),
      field('energy', 'Énergie', 'text', '', 'Énergie indiquée sur le certificat d’immatriculation.'),
      field('fiscalPower', 'Puissance fiscale', 'number', 'CV', 'Valeur de puissance fiscale inscrite sur le document du véhicule.'),
      field('seats', 'Nombre de places, conducteur inclus', 'number', 'places', 'Comptez les places homologuées, conducteur compris.'),
      field('cabType', 'Type de cabine', 'select', '', 'Choisissez avancée ou normale selon la position de la cabine.', ['avancée', 'normale']),
      field('axleReference', 'Repère de l’essieu arrière', 'select', '', 'Choisissez le milieu du tandem si le véhicule possède deux essieux arrière.', ['rear', 'tandem']),
    ],
    [
      field('F', 'F (ou F′)', 'number', 'm', 'Mesurez l’empattement jusqu’à l’essieu arrière ou au milieu du tandem, selon le repère choisi.'),
      field('overallLength', 'Longueur hors tout L', 'number', 'm', 'Mesurez la longueur totale du véhicule carrossé, pare-chocs compris.'),
      field('overallWidth', 'Largeur hors tout l', 'number', 'm', 'Mesurez la plus grande largeur extérieure de la carrosserie.'),
      field('insideLength', 'T', 'number', 'm', 'Mesurez entre les faces intérieures avant et arrière du plateau.'),
      field('insideWidth', 'Largeur intérieure', 'number', 'm', 'Mesurez entre les faces intérieures des ridelles.'),
      field('sideHeight', 'S', 'number', 'm', 'Mesurez verticalement du plancher au bord supérieur des ridelles.'),
      field('X', 'X', 'number', 'm', 'Mesurez de l’essieu arrière ou du milieu du tandem à l’extrémité intérieure arrière.'),
      field('yOverride', 'Y manuel (facultatif)', 'number', 'm', 'Saisissez une valeur seulement pour une charge dissymétrique ou une grue ; elle remplace T/2 − X.'),
      field('maxOverhangIncrement', 'Majoration du porte-à-faux maximal', 'number', 'm', 'Valeur ajoutée à X ; la valeur réglementaire initiale est 0,12 m.'),
      field('makerMinOverhang', 'Porte-à-faux minimal constructeur (facultatif)', 'number', 'm', 'Recopiez la limite minimale fournie par le constructeur du châssis.'),
      field('makerMaxOverhang', 'Porte-à-faux maximal constructeur (facultatif)', 'number', 'm', 'Recopiez la limite maximale fournie par le constructeur du châssis.'),
    ],
    [
      field('PTC', 'PTC', 'number', 't', 'Masse totale maximale autorisée inscrite sur les documents du véhicule.'),
      field('pvFront', 'PV.AV', 'number', 't', 'Pesez le véhicule à vide sur l’essieu avant.'),
      field('pvRear', 'PV.AR', 'number', 't', 'Pesez le véhicule à vide sur l’essieu arrière ou le tandem.'),
      field('allowedFront', 'Charge autorisée essieu avant', 'number', 't', 'Reprenez la charge maximale d’essieu indiquée par le constructeur.'),
      field('allowedRear', 'Charge autorisée essieu arrière', 'number', 't', 'Reprenez la charge maximale d’essieu arrière ou de tandem indiquée par le constructeur.'),
    ],
    [
      field('articles', 'Articles / remarques', 'textarea', '', 'Inscrivez les observations et articles à reporter sur la page 3.', undefined, true),
      field('place', 'Lieu', 'text', '', 'Commune où le certificat est établi.'),
      field('documentDate', 'Date', 'date', '', 'Date d’établissement du certificat.'),
    ],
  ];

  protected readonly loading = signal(true);
  protected readonly listError = signal('');
  protected readonly actionError = signal('');
  protected readonly notice = signal('');
  protected readonly records = signal<CarrossageListItem[]>([]);
  protected readonly settingsOpen = signal(false);
  protected readonly settingsSaving = signal(false);
  protected readonly settingsError = signal('');
  protected readonly builderSettings = signal<CarrossageBuilderSettings>({
    builderName: DEFAULT_CARROSSAGE_DRAFT.builderName,
    builderAddress: '',
    builderPhone: '',
  });
  protected readonly settingsDraft = signal<CarrossageBuilderSettings>({
    builderName: DEFAULT_CARROSSAGE_DRAFT.builderName,
    builderAddress: '',
    builderPhone: '',
  });
  protected readonly search = signal('');
  protected readonly editing = signal(false);
  protected readonly recordId = signal<number | null>(null);
  protected readonly documentNumber = signal('');
  protected readonly recordStatus = signal<'DRAFT' | 'FINAL'>('DRAFT');
  protected readonly draft = signal<CarrossageDraft>({ ...DEFAULT_CARROSSAGE_DRAFT });
  protected readonly savedDraft = signal<CarrossageDraft | null>(null);
  protected readonly hasUnsavedChanges = computed(() => {
    const saved = this.savedDraft();
    return saved === null || JSON.stringify(this.draft()) !== JSON.stringify(saved);
  });
  protected readonly step = signal(0);
  protected readonly saving = signal(false);
  protected readonly calculated = computed(() => calculateCarrossage(this.draft()));
  protected readonly calibrationMode = signal(false);
  protected readonly completedSteps = computed(() => {
    const draft = this.draft();
    const checks = [
      Boolean(draft.ownerName.trim() && draft.builderName.trim()),
      Boolean(draft.brand.trim() && draft.vin.trim()),
      Boolean(draft.F && draft.overallLength && draft.overallWidth),
      Boolean(draft.PTC && draft.pvFront && draft.pvRear),
      Boolean(draft.place.trim() && draft.documentDate),
    ];
    return checks.filter(Boolean).length;
  });
  protected readonly completionPercent = computed(() =>
    Math.round((this.completedSteps() / this.steps.length) * 100),
  );
  protected readonly draftCount = computed(() =>
    this.records().filter((item) => item.status === 'DRAFT').length,
  );
  protected readonly finalCount = computed(() =>
    this.records().filter((item) => item.status === 'FINAL').length,
  );

  ngOnInit(): void {
    void this.loadRecords();
    void this.loadBuilderSettings();
  }

  protected async loadBuilderSettings(): Promise<void> {
    try {
      this.builderSettings.set(await this.api.getSettings());
    } catch (error: unknown) {
      this.settingsError.set(this.errorMessage(error, 'Les paramètres du carrossier n’ont pas pu être chargés.'));
    }
  }

  protected openSettings(): void {
    this.settingsDraft.set({ ...this.builderSettings() });
    this.settingsError.set('');
    this.settingsOpen.set(true);
  }

  protected closeSettings(): void {
    if (!this.settingsSaving()) this.settingsOpen.set(false);
  }

  protected updateSetting(name: keyof CarrossageBuilderSettings, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.settingsDraft.update((draft) => ({ ...draft, [name]: value }));
  }

  protected async saveSettings(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.settingsDraft().builderName.trim()) {
      this.settingsError.set('Le nom du carrossier est obligatoire.');
      return;
    }
    this.settingsSaving.set(true);
    this.settingsError.set('');
    try {
      const saved = await this.api.updateSettings({
        ...this.settingsDraft(),
        builderName: this.settingsDraft().builderName.trim(),
      });
      this.builderSettings.set(saved);
      this.settingsOpen.set(false);
      this.notice.set('Les paramètres du carrossier ont été enregistrés.');
    } catch (error: unknown) {
      this.settingsError.set(this.errorMessage(error, 'Les paramètres n’ont pas pu être enregistrés.'));
    } finally {
      this.settingsSaving.set(false);
    }
  }

  protected async loadRecords(): Promise<void> {
    this.loading.set(true);
    this.listError.set('');
    try {
      this.records.set(await this.api.list(this.search()));
    } catch (error: unknown) {
      this.listError.set(this.errorMessage(error, 'La liste des certificats n’a pas pu être chargée.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    void this.loadRecords();
  }

  protected startNew(): void {
    this.recordId.set(null);
    this.documentNumber.set('');
    this.recordStatus.set('DRAFT');
    this.savedDraft.set(null);
    this.draft.set({
      ...DEFAULT_CARROSSAGE_DRAFT,
      builderName: this.builderSettings().builderName,
      builderAddress: this.builderSettings().builderAddress,
      builderPhone: this.builderSettings().builderPhone,
    });
    this.step.set(0);
    this.actionError.set('');
    this.notice.set('');
    this.editing.set(true);
  }

  protected async openRecord(item: CarrossageListItem): Promise<void> {
    this.actionError.set('');
    try {
      const record = await this.api.get(item.id);
      this.loadRecordIntoEditor(record);
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être ouvert.'));
    }
  }

  protected async duplicate(item: CarrossageListItem): Promise<void> {
    this.actionError.set('');
    try {
      const record = await this.api.duplicate(item.id);
      this.loadRecordIntoEditor(record);
      this.notice.set(`Copie créée : ${record.documentNumber}.`);
      await this.loadRecords();
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être dupliqué.'));
    }
  }

  protected async deleteRecord(item: CarrossageListItem): Promise<void> {
    if (!window.confirm(`Supprimer le certificat ${item.documentNumber} ? Cette action est définitive.`)) return;
    this.actionError.set('');
    try {
      await this.api.delete(item.id);
      this.notice.set(`${item.documentNumber} a été supprimé.`);
      await this.loadRecords();
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être supprimé.'));
    }
  }

  protected updateField(name: FieldName, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    this.draft.update((draft) => ({ ...draft, [name]: target.value }));
  }

  protected changeStep(next: number): void {
    this.step.set(Math.max(0, Math.min(this.steps.length - 1, next)));
  }

  protected async saveDraft(): Promise<CarrossageRecord | null> {
    if (this.saving()) return null;
    this.saving.set(true);
    this.actionError.set('');
    try {
      const id = this.recordId();
      const saved = id === null
        ? await this.api.create(this.draft())
        : await this.api.update(id, this.draft());
      this.recordId.set(saved.id);
      this.documentNumber.set(saved.documentNumber);
      this.recordStatus.set(saved.status);
      this.draft.set({ ...saved.fields });
      this.savedDraft.set({ ...saved.fields });
      this.notice.set(`Brouillon ${saved.documentNumber} enregistré.`);
      await this.loadRecords();
      return saved;
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le brouillon n’a pas pu être enregistré.'));
      return null;
    } finally {
      this.saving.set(false);
    }
  }

  protected async print(finalize: boolean): Promise<void> {
    const result = this.calculated();
    if (finalize && result.errors.length) {
      this.actionError.set('Corrigez les erreurs signalées avant de finaliser le certificat.');
      this.step.set(4);
      return;
    }
    const saved = await this.saveDraft();
    if (!saved) return;
    this.actionError.set('');
    try {
      await this.startPrint(saved.fields);
      if (finalize) {
        const printed = await this.api.markPrinted(saved.id);
        this.documentNumber.set(printed.documentNumber);
        this.recordStatus.set(printed.status);
        this.notice.set(`Certificat ${printed.documentNumber} finalisé après impression.`);
        await this.loadRecords();
      } else {
        this.notice.set('Le certificat est prêt à être imprimé.');
      }
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être imprimé.'));
    }
  }

  protected async printCalibration(): Promise<void> {
    if (this.saving()) return;
    this.calibrationMode.set(true);
    this.actionError.set('');
    try {
      await this.startPrint({ ...this.draft(), calibration: 'true' } as unknown as CarrossageDraft);
      this.notice.set('Le mode de calibration est prêt à être imprimé.');
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le mode de calibration n’a pas pu être imprimé.'));
    } finally {
      this.calibrationMode.set(false);
      this.changeDetector.detectChanges();
    }
  }

  protected async reprint(item: CarrossageListItem): Promise<void> {
    try {
      const record = await this.api.get(item.id);
      this.loadRecordIntoEditor(record);
      this.step.set(4);
      await this.startPrint(undefined, record.id);
      this.notice.set(`Copie ${record.documentNumber} prête à être imprimée.`);
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être réimprimé.'));
    }
  }

  protected reprintCurrent(): void {
    const id = this.recordId();
    if (id === null) return;
    const item = this.records().find((record) => record.id === id);
    if (item) {
      void this.reprint(item);
      return;
    }
    void this.startPrint(undefined, id).then(() => {
      this.notice.set(`Copie ${this.documentNumber()} prête à être imprimée.`);
    }).catch((error: unknown) => {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être réimprimé.'));
    });
  }

  protected backToList(): void {
    if (this.saving()) return;
    this.editing.set(false);
    this.actionError.set('');
    void this.loadRecords();
  }

  protected length(value: number | null): string {
    return formatCarrossageLength(value);
  }

  protected weight(value: number | null): string {
    return formatCarrossageWeight(value);
  }

  protected weightField(name: 'pvFront' | 'pvRear'): string {
    return this.weight(parseCarrossageNumber(this.draft()[name]));
  }

  protected surface(value: number | null): string {
    return value === null ? '—' : formatCarrossageLength(value);
  }

  protected fieldValue(name: FieldName): string {
    return this.draft()[name];
  }

  protected displayDate(value: string | null): string {
    if (!value) return '';
    const date = new Date(`${value}T12:00:00`);
    return new Intl.DateTimeFormat('fr-FR').format(date);
  }

  private loadRecordIntoEditor(record: CarrossageRecord): void {
    this.recordId.set(record.id);
    this.documentNumber.set(record.documentNumber);
    this.recordStatus.set(record.status);
    this.draft.set(this.normalizeSavedDraft(record.fields));
    this.savedDraft.set(this.normalizeSavedDraft(record.fields));
    this.step.set(0);
    this.editing.set(true);
    this.notice.set(record.status === 'FINAL'
      ? `Modification du certificat ${record.documentNumber} : les changements seront enregistrés sur ce même certificat.`
      : '');
  }

  private normalizeSavedDraft(fields: CarrossageDraft): CarrossageDraft {
    const saved = fields as CarrossageDraft & { PC?: string; M?: string; Ca?: string };
    const draft = { ...DEFAULT_CARROSSAGE_DRAFT, ...fields };
    if (!draft.PV.trim()) {
      const oldComponents = [saved.PC, saved.M, saved.Ca]
        .map((value) => value === undefined ? null : parseCarrossageNumber(value));
      const oldTotal = oldComponents.every((value) => value !== null)
        ? oldComponents.reduce<number>((total, value) => total + (value ?? 0), 0)
        : null;
      const axleWeights = [draft.pvFront, draft.pvRear].map(parseCarrossageNumber);
      const axleTotal = axleWeights.every((value) => value !== null)
        ? axleWeights.reduce<number>((total, value) => total + (value ?? 0), 0)
        : null;
      const total = oldTotal ?? axleTotal;
      if (total !== null) draft.PV = total.toFixed(3);
    }

    if (!draft.P.trim()) {
      const seats = parseCarrossageNumber(draft.seats);
      if (seats !== null) draft.P = (seats * 0.075).toFixed(3);
    }
    if (!draft.passengerFront.trim() || !draft.passengerRear.trim()) {
      const passengerWeight = parseCarrossageNumber(draft.P);
      if (passengerWeight !== null) {
        if (!draft.passengerFront.trim()) {
          draft.passengerFront = (
            draft.cabType === 'avancée' ? passengerWeight : passengerWeight * 2 / 3
          ).toFixed(3);
        }
        if (!draft.passengerRear.trim()) {
          draft.passengerRear = (
            draft.cabType === 'avancée' ? 0 : passengerWeight / 3
          ).toFixed(3);
        }
      }
    }
    return draft;
  }

  private async startPrint(fields?: CarrossageDraft, recordId?: number): Promise<void> {
    this.saving.set(true);
    try {
      const pdf = recordId
        ? await this.api.printRecord(recordId)
        : await this.api.print(fields ?? this.draft());
      const blobUrl = URL.createObjectURL(pdf);
      const frame = document.createElement('iframe');
      frame.className = 'carrossage-server-print';
      frame.style.display = 'none';
      frame.src = blobUrl;
      document.body.append(frame);
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          try {
            frame.contentWindow?.focus();
            frame.contentWindow?.print();
          } finally {
            setTimeout(() => {
              frame.remove();
              URL.revokeObjectURL(blobUrl);
              resolve();
            }, 1000);
          }
        });
      });
    } finally {
      this.saving.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'Impossible de joindre le serveur. Vérifiez la connexion.';
      if (error.status === 401 || error.status === 403) return 'Votre session a expiré. Reconnectez-vous.';
      if (error.status === 404) return 'Ce certificat est introuvable. Actualisez la page.';
      if (error.status === 409) return 'Ce certificat est déjà finalisé et ne peut plus être modifié.';
      return `${fallback} (HTTP ${error.status}).`;
    }
    return fallback;
  }
}
