import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  calculateCarrossage,
  DEFAULT_CARROSSAGE_DRAFT,
  formatCarrossageLength,
  formatCarrossageWeight,
  type CarrossageDraft,
} from './carrossage-calculations';
import {
  createCarrossagePrintValues,
} from './carrossage-print-layout';
import { CarrossagePrintPage1 } from './carrossage-print-page-1';
import { CarrossagePrintPage2 } from './carrossage-print-page-2';
import { CarrossagePrintPage3 } from './carrossage-print-page-3';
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
  imports: [CarrossagePrintPage1, CarrossagePrintPage2, CarrossagePrintPage3],
  styleUrl: './carrossage.css',
  templateUrl: './carrossage.html',
})
export class Carrossage implements OnInit {
  private readonly api = inject(CarrossageApi);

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
      field('builderPhone', 'Téléphone', 'text', '', 'Numéro de téléphone professionnel.', undefined, true),
      field('ownerName', 'Propriétaire', 'text', '', 'Nom complet du propriétaire ; les caractères arabes sont acceptés.', undefined, true),
      field('bodyType', 'Type de carrosserie', 'text', '', 'Désignation de la carrosserie montée.', undefined, true),
    ],
    [
      field('genre', 'Genre', 'text', '', 'Genre inscrit sur le certificat d’immatriculation.'),
      field('brand', 'Marque', 'text', '', 'Marque constructeur du véhicule.'),
      field('vehicleType', 'Type', 'text', '', 'Type ou variante figurant sur les documents du véhicule.'),
      field('vin', 'N° VIN / châssis', 'text', '', 'Recopiez le numéro frappé sur le châssis.'),
      field('registration', 'Immatriculation', 'text', '', 'Numéro de la plaque d’immatriculation.'),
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
      field('insideLength', 'Longueur intérieure du plateau T', 'number', 'm', 'Mesurez entre les faces intérieures avant et arrière du plateau.'),
      field('insideWidth', 'Largeur intérieure du plateau', 'number', 'm', 'Mesurez entre les faces intérieures des ridelles.'),
      field('sideHeight', 'Hauteur des ridelles S', 'number', 'm', 'Mesurez verticalement du plancher au bord supérieur des ridelles.'),
      field('X', 'X', 'number', 'm', 'Mesurez de l’essieu arrière ou du milieu du tandem à l’extrémité intérieure arrière.'),
      field('yOverride', 'Y manuel (facultatif)', 'number', 'm', 'Saisissez une valeur seulement pour une charge dissymétrique ou une grue ; elle remplace T/2 − X.'),
      field('maxOverhangIncrement', 'Majoration du porte-à-faux maximal', 'number', 'm', 'Valeur ajoutée à X ; la valeur réglementaire initiale est 0,12 m.'),
      field('makerMinOverhang', 'Porte-à-faux minimal constructeur (facultatif)', 'number', 'm', 'Recopiez la limite minimale fournie par le constructeur du châssis.'),
      field('makerMaxOverhang', 'Porte-à-faux maximal constructeur (facultatif)', 'number', 'm', 'Recopiez la limite maximale fournie par le constructeur du châssis.'),
    ],
    [
      field('PTC', 'PTC', 'number', 't', 'Masse totale maximale autorisée inscrite sur les documents du véhicule.'),
      field('PC', 'PC', 'number', 't', 'Poids du châssis-cabine indiqué par le constructeur.'),
      field('M', 'M', 'number', 't', 'Masse des éléments et équipements à prendre en compte, selon les documents techniques.'),
      field('Ca', 'Ca', 'number', 't', 'Masse des accessoires ajoutés au véhicule avant la carrosserie.'),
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
  protected readonly step = signal(0);
  protected readonly saving = signal(false);
  protected readonly printMode = signal<'draft' | 'final' | null>(null);
  protected readonly calibrationMode = signal(false);
  protected readonly calculated = computed(() => calculateCarrossage(this.draft()));
  protected readonly printValues = computed(() =>
    createCarrossagePrintValues(this.draft(), this.calculated()),
  );
  protected readonly isDraft = computed(() => this.printMode() === 'draft');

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
    this.draft.set({
      ...DEFAULT_CARROSSAGE_DRAFT,
      builderName: this.builderSettings().builderName,
      builderAddress: this.builderSettings().builderAddress,
      builderPhone: this.builderSettings().builderPhone,
    });
    this.step.set(0);
    this.calibrationMode.set(false);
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

  protected toggleCalibrationMode(): void {
    this.calibrationMode.update((enabled) => !enabled);
  }

  protected async saveDraft(): Promise<CarrossageRecord | null> {
    if (this.saving()) return null;
    if (this.recordStatus() === 'FINAL') {
      this.actionError.set('Un certificat finalisé est en lecture seule. Dupliquez-le pour créer une nouvelle version.');
      return null;
    }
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
    this.printMode.set(finalize ? 'final' : 'draft');
    this.actionError.set('');
    this.schedulePrint(() => void this.afterPrint(saved.id, finalize));
  }

  protected async reprint(item: CarrossageListItem): Promise<void> {
    try {
      const record = await this.api.get(item.id);
      this.loadRecordIntoEditor(record);
      this.printMode.set(record.status === 'FINAL' ? 'final' : 'draft');
      this.schedulePrint(() => void this.afterPrint(record.id, record.status === 'FINAL'));
    } catch (error: unknown) {
      this.actionError.set(this.errorMessage(error, 'Le certificat n’a pas pu être réimprimé.'));
    }
  }

  protected backToList(): void {
    if (this.saving()) return;
    this.editing.set(false);
    this.printMode.set(null);
    this.calibrationMode.set(false);
    document.body.classList.remove('carrossage-print-mode');
    this.actionError.set('');
    void this.loadRecords();
  }

  protected length(value: number | null): string {
    return formatCarrossageLength(value);
  }

  protected weight(value: number | null): string {
    return formatCarrossageWeight(value);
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
    this.draft.set({ ...DEFAULT_CARROSSAGE_DRAFT, ...record.fields });
    this.step.set(0);
    this.calibrationMode.set(false);
    this.editing.set(true);
    this.notice.set('');
  }

  private async afterPrint(id: number, finalize: boolean): Promise<void> {
    this.printMode.set(null);
    document.body.classList.remove('carrossage-print-mode');
    if (finalize) {
      try {
        const saved = await this.api.markPrinted(id);
        this.documentNumber.set(saved.documentNumber);
        this.recordStatus.set(saved.status);
        this.notice.set(`Certificat ${saved.documentNumber} enregistré après l’impression.`);
      } catch (error: unknown) {
        this.actionError.set(this.errorMessage(
          error,
          'L’impression est terminée, mais son statut n’a pas pu être enregistré.',
        ));
      }
    } else {
      this.notice.set('Impression du brouillon terminée ; le certificat reste en brouillon.');
    }
    await this.loadRecords();
  }

  private schedulePrint(afterPrint: () => void): void {
    document.body.classList.add('carrossage-print-mode');
    requestAnimationFrame(() => {
      void this.waitForPrintAssets()
        .then(() => {
          window.addEventListener('afterprint', afterPrint, { once: true });
          window.print();
        })
        .catch((error: unknown) => {
          this.printMode.set(null);
          document.body.classList.remove('carrossage-print-mode');
          const reason = error instanceof Error ? ` ${error.message}` : '';
          this.actionError.set(`Le certificat n’a pas été imprimé : les pages ou les polices n’ont pas pu être chargées.${reason}`);
        });
    });
  }

  private async waitForPrintAssets(): Promise<void> {
    if (!('fonts' in document)) return;

    const [serifFaces, arabicFaces] = await Promise.all([
      document.fonts.load('700 7px "Noto Serif"', 'ANNEXE'),
      document.fonts.load('700 7px "Noto Naskh Arabic"', 'مرحبا'),
    ]);
    if (!serifFaces.length || !arabicFaces.length) {
      throw new Error('Les polices intégrées Noto Serif / Noto Naskh Arabic sont indisponibles.');
    }

    const sources = Array.from(
      document.querySelectorAll<SVGImageElement>('.print-document .print-svg-page image'),
    )
      .map((image) => image.getAttribute('href'))
      .filter((source): source is string => source !== null);
    if (sources.length !== 3) {
      throw new Error('Les trois pages SVG du certificat sont introuvables.');
    }

    await Promise.all(sources.map((source) => this.loadPrintImage(source)));
    await document.fonts.ready;
  }

  private loadPrintImage(source: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`Ressource SVG inaccessible : ${source}`));
      image.src = source;
      if (image.complete) {
        if (image.naturalWidth > 0) resolve();
        else reject(new Error(`Ressource SVG inaccessible : ${source}`));
      }
    });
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
