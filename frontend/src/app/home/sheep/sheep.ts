import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  SavePregnancyRequest,
  SaveSheepRequest,
  SheepHealthStatus,
  SheepLifeStatus,
  SheepPregnancy,
  SheepPregnancyStatus,
  SheepRecord,
  SheepSex,
  SheepApi,
} from './sheep-api.service';

const GESTATION_DAYS = 147;

@Component({
  imports: [],
  selector: 'app-sheep',
  styleUrl: './sheep.css',
  templateUrl: './sheep.html',
})
export class Sheep implements OnInit {
  private readonly api = inject(SheepApi);

  protected readonly records = signal<SheepRecord[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly pageError = signal('');
  protected readonly formError = signal('');
  protected readonly query = signal('');
  protected readonly sheepFormOpen = signal(false);
  protected readonly editingSheep = signal<SheepRecord | null>(null);
  protected readonly pregnancyFormOpen = signal(false);
  protected readonly pregnancyEwe = signal<SheepRecord | null>(null);
  protected readonly editingPregnancy = signal<SheepPregnancy | null>(null);
  protected readonly matingDate = signal('');
  protected readonly pregnancyStatus = signal<SheepPregnancyStatus>('PREGNANT');

  protected readonly filteredRecords = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('fr');
    return this.records().filter((sheep) => {
      if (!query) return true;
      return `${sheep.tagNumber} ${sheep.name} ${sheep.breed} ${sheep.healthNotes}`
        .toLocaleLowerCase('fr')
        .includes(query);
    });
  });
  protected readonly activeCount = computed(
    () => this.records().filter((sheep) => sheep.lifeStatus === 'ACTIVE').length,
  );
  protected readonly pregnantCount = computed(
    () => this.records().filter(
      (sheep) => sheep.lifeStatus === 'ACTIVE' && this.activePregnancy(sheep) !== null,
    ).length,
  );
  protected readonly dueSoonCount = computed(
    () => this.records()
      .filter((sheep) => sheep.lifeStatus === 'ACTIVE')
      .flatMap((sheep) => sheep.pregnancies)
      .filter((pregnancy) => pregnancy.status === 'PREGNANT')
      .filter((pregnancy) => this.daysUntilDelivery(pregnancy.expectedDeliveryOn) <= 14)
      .length,
  );
  protected readonly lambedThisYearCount = computed(() => {
    const year = new Date().getFullYear();
    return this.records()
      .flatMap((sheep) => sheep.pregnancies)
      .filter(
        (pregnancy) =>
          pregnancy.status === 'DELIVERED' &&
          pregnancy.lambedOn?.startsWith(String(year)),
      )
      .length;
  });
  protected readonly estimatedDeliveryDate = computed(() =>
    this.matingDate() ? this.addDays(this.matingDate(), GESTATION_DAYS) : '',
  );

  ngOnInit(): void {
    void this.loadRecords();
  }

  protected async loadRecords(): Promise<void> {
    this.loading.set(true);
    this.pageError.set('');
    try {
      this.records.set(await this.api.list());
    } catch (error: unknown) {
      this.pageError.set(this.errorMessage(error, 'Impossible de charger le troupeau.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected updateQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected openSheepForm(sheep: SheepRecord | null = null): void {
    this.editingSheep.set(sheep);
    this.formError.set('');
    this.sheepFormOpen.set(true);
  }

  protected closeSheepForm(): void {
    this.sheepFormOpen.set(false);
    this.editingSheep.set(null);
    this.formError.set('');
  }

  protected async saveSheep(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);
    const weightText = String(data.get('weightKg') ?? '').trim();
    const weightKg = weightText ? Number(weightText) : null;
    const request: SaveSheepRequest = {
      tagNumber: String(data.get('tagNumber') ?? '').trim(),
      name: String(data.get('name') ?? '').trim(),
      breed: String(data.get('breed') ?? '').trim(),
      sex: String(data.get('sex') ?? 'EWE') as SheepSex,
      birthDate: this.nullableString(data.get('birthDate')),
      acquiredOn: this.nullableString(data.get('acquiredOn')),
      weightKg,
      lifeStatus: String(data.get('lifeStatus') ?? 'ACTIVE') as SheepLifeStatus,
      healthStatus: String(data.get('healthStatus') ?? 'GOOD') as SheepHealthStatus,
      healthNotes: String(data.get('healthNotes') ?? '').trim(),
      notes: String(data.get('notes') ?? '').trim(),
    };
    if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg <= 0)) {
      this.formError.set('Le poids doit être un nombre positif.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    try {
      const sheep = this.editingSheep();
      if (sheep) await this.api.update(sheep.id, request);
      else await this.api.create(request);
      this.closeSheepForm();
      await this.loadRecords();
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error, 'La fiche du mouton n’a pas pu être enregistrée.'));
    } finally {
      this.saving.set(false);
    }
  }

  protected async deleteSheep(sheep: SheepRecord): Promise<void> {
    if (!window.confirm(`Supprimer la fiche ${sheep.tagNumber} et son historique ?`)) return;
    this.pageError.set('');
    try {
      await this.api.delete(sheep.id);
      await this.loadRecords();
    } catch (error: unknown) {
      this.pageError.set(this.errorMessage(error, 'La fiche n’a pas pu être supprimée.'));
    }
  }

  protected openPregnancyForm(sheep: SheepRecord, pregnancy: SheepPregnancy | null = null): void {
    this.pregnancyEwe.set(sheep);
    this.editingPregnancy.set(pregnancy);
    this.matingDate.set(pregnancy?.matedOn ?? this.today());
    this.pregnancyStatus.set(pregnancy?.status ?? 'PREGNANT');
    this.formError.set('');
    this.pregnancyFormOpen.set(true);
  }

  protected closePregnancyForm(): void {
    this.pregnancyFormOpen.set(false);
    this.pregnancyEwe.set(null);
    this.editingPregnancy.set(null);
    this.formError.set('');
  }

  protected updateMatingDate(event: Event): void {
    this.matingDate.set((event.target as HTMLInputElement).value);
  }

  protected updatePregnancyStatus(event: Event): void {
    this.pregnancyStatus.set((event.target as HTMLSelectElement).value as SheepPregnancyStatus);
  }

  protected async savePregnancy(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;
    const sheep = this.pregnancyEwe();
    if (!sheep) return;
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const status = String(data.get('status') ?? 'PREGNANT') as SheepPregnancyStatus;
    const lambCountValue = String(data.get('lambCount') ?? '').trim();
    const request: SavePregnancyRequest = {
      matedOn: String(data.get('matedOn') ?? ''),
      ramTag: String(data.get('ramTag') ?? '').trim(),
      status,
      lambedOn: status === 'DELIVERED' ? this.nullableString(data.get('lambedOn')) : null,
      lambCount: status === 'DELIVERED' && lambCountValue ? Number(lambCountValue) : null,
      notes: String(data.get('notes') ?? '').trim(),
    };
    if (status === 'DELIVERED' && (!request.lambedOn || request.lambCount === null)) {
      this.formError.set('Pour une mise bas, renseignez la date et le nombre d’agneaux.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    try {
      const pregnancy = this.editingPregnancy();
      if (pregnancy) await this.api.updatePregnancy(sheep.id, pregnancy.id, request);
      else await this.api.createPregnancy(sheep.id, request);
      this.closePregnancyForm();
      await this.loadRecords();
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error, 'Le suivi de reproduction n’a pas pu être enregistré.'));
    } finally {
      this.saving.set(false);
    }
  }

  protected async deletePregnancy(sheep: SheepRecord, pregnancy: SheepPregnancy): Promise<void> {
    if (!window.confirm('Supprimer cet enregistrement de reproduction ?')) return;
    this.pageError.set('');
    try {
      await this.api.deletePregnancy(sheep.id, pregnancy.id);
      await this.loadRecords();
    } catch (error: unknown) {
      this.pageError.set(this.errorMessage(error, 'Cet enregistrement n’a pas pu être supprimé.'));
    }
  }

  protected activePregnancy(sheep: SheepRecord): SheepPregnancy | null {
    return sheep.pregnancies.find((pregnancy) => pregnancy.status === 'PREGNANT') ?? null;
  }

  protected daysUntilDelivery(date: string): number {
    return Math.round((this.parseDate(date).getTime() - this.parseDate(this.today()).getTime()) / 86_400_000);
  }

  protected pregnancyProgress(pregnancy: SheepPregnancy): number {
    const daysElapsed = GESTATION_DAYS - this.daysUntilDelivery(pregnancy.expectedDeliveryOn);
    return Math.min(100, Math.max(3, (daysElapsed / GESTATION_DAYS) * 100));
  }

  protected dueLabel(pregnancy: SheepPregnancy): string {
    const days = this.daysUntilDelivery(pregnancy.expectedDeliveryOn);
    if (days < 0) return `En retard de ${Math.abs(days)} j`;
    if (days === 0) return 'Aujourd’hui';
    return `Dans ${days} j`;
  }

  protected sexLabel(sex: SheepSex): string {
    return sex === 'EWE' ? 'Brebis' : sex === 'RAM' ? 'Bélier' : 'Agneau / agnelle';
  }

  protected lifeStatusLabel(status: SheepLifeStatus): string {
    return status === 'ACTIVE' ? 'Dans le troupeau' : status === 'SOLD' ? 'Vendu' : 'Décédé';
  }

  protected healthStatusLabel(status: SheepHealthStatus): string {
    switch (status) {
      case 'WATCH':
        return 'À surveiller';
      case 'TREATMENT':
        return 'Sous traitement';
      case 'QUARANTINE':
        return 'Isolement';
      default:
        return 'Bon état';
    }
  }

  protected pregnancyStatusLabel(status: SheepPregnancyStatus): string {
    switch (status) {
      case 'DELIVERED':
        return 'Agnelée';
      case 'NOT_PREGNANT':
        return 'Non gestante';
      case 'LOST':
        return 'Perte de gestation';
      default:
        return 'Gestante';
    }
  }

  protected formatDate(value: string | null): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(this.parseDate(value));
  }

  protected formatWeight(value: number | null): string {
    if (value === null) return 'Non renseigné';
    return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(value)} kg`;
  }

  protected ageLabel(birthDate: string | null): string {
    if (!birthDate) return 'Non renseigné';
    const birth = this.parseDate(birthDate);
    const today = this.parseDate(this.today());
    let months = (today.getFullYear() - birth.getFullYear()) * 12 + today.getMonth() - birth.getMonth();
    if (today.getDate() < birth.getDate()) months -= 1;
    if (months < 0) return 'Naissance à venir';
    if (months < 12) return months === 0 ? 'Moins d’un mois' : `${months} mois`;
    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;
    return `${years} an${years === 1 ? '' : 's'}${remainingMonths ? ` ${remainingMonths} mois` : ''}`;
  }

  private today(): string {
    return this.toIsoDate(new Date());
  }

  private addDays(value: string, days: number): string {
    const date = this.parseDate(value);
    date.setDate(date.getDate() + days);
    return this.toIsoDate(date);
  }

  private parseDate(value: string): Date {
    return new Date(`${value}T12:00:00`);
  }

  private toIsoDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private nullableString(value: FormDataEntryValue | null): string | null {
    const trimmed = String(value ?? '').trim();
    return trimmed || null;
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.error && typeof error.error.message === 'string') {
      return error.error.message;
    }
    return fallback;
  }
}
