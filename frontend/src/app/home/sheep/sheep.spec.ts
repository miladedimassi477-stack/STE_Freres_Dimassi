import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  SaveSheepRequest,
  SheepApi,
  SheepRecord,
} from './sheep-api.service';
import { Sheep } from './sheep';

describe('Sheep', () => {
  let fixture: ComponentFixture<Sheep>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Sheep],
      providers: [{ provide: SheepApi, useValue: api }],
    }).compileComponents();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function mount(): Promise<void> {
    fixture = TestBed.createComponent(Sheep);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows stock and active pregnancy information from saved records', async () => {
    const ewe = makeSheep();
    const due = addDays(today(), 7);
    ewe.pregnancies = [
      {
        id: 11,
        matedOn: addDays(due, -147),
        expectedDeliveryOn: due,
        ramTag: 'RAM-3',
        status: 'PREGNANT',
        lambedOn: null,
        lambCount: null,
        notes: 'Contrôle prévu',
      },
    ];
    api.records.push(ewe, { ...makeSheep(2), sex: 'RAM' });
    await mount();

    expect(element().textContent).toContain('Animaux en stock');
    expect(element().textContent).toContain('Brebis gestantes');
    expect(element().textContent).toContain('Mises bas à surveiller');
    expect(element().textContent).toContain('Gestation suivie');
    expect(element().textContent).toContain('Terme estimé');
    expect(element().querySelectorAll('.sheep-card')).toHaveLength(2);
  });

  it('previews an estimated delivery date 147 days after mating', async () => {
    api.records.push(makeSheep());
    await mount();
    (element().querySelector('.sheep-button-repro') as HTMLButtonElement).click();
    fixture.detectChanges();

    const matingDate = element().querySelector('input[name="matedOn"]') as HTMLInputElement;
    matingDate.value = '2027-01-01';
    matingDate.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(element().querySelector('.sheep-due-preview')?.textContent).toContain('28 mai 2027');
    expect(element().querySelector('.sheep-due-preview')?.textContent).toContain('147 jours');
  });

  it('records a breeding date and ram against the selected ewe', async () => {
    api.records.push(makeSheep());
    await mount();
    (element().querySelector('.sheep-button-repro') as HTMLButtonElement).click();
    fixture.detectChanges();
    const form = element().querySelector('.sheep-pregnancy-dialog form') as HTMLFormElement;
    (form.elements.namedItem('matedOn') as HTMLInputElement).value = '2027-01-01';
    (form.elements.namedItem('ramTag') as HTMLInputElement).value = 'RAM-9';
    (form.elements.namedItem('notes') as HTMLTextAreaElement).value = 'Saillie observée';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.createPregnancy).toHaveBeenCalledWith(1, {
      matedOn: '2027-01-01',
      ramTag: 'RAM-9',
      status: 'PREGNANT',
      lambedOn: null,
      lambCount: null,
      notes: 'Saillie observée',
    });
  });

  it('saves a sheep profile through the backend API', async () => {
    await mount();
    (element().querySelector('.sheep-hero .sheep-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const form = element().querySelector('.sheep-form') as HTMLFormElement;
    (form.elements.namedItem('tagNumber') as HTMLInputElement).value = 'OV-52';
    (form.elements.namedItem('breed') as HTMLInputElement).value = 'Barbarine';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tagNumber: 'OV-52',
        name: '',
        breed: 'Barbarine',
        sex: 'EWE',
        weightKg: null,
      }),
    );
  });
});

function createApi() {
  const records: SheepRecord[] = [];
  return {
    records,
    list: vi.fn(async () => records),
    create: vi.fn(async (request: SaveSheepRequest) => ({
      ...request,
      id: records.length + 1,
      pregnancies: [],
    })),
    update: vi.fn(async (id: number, request: SaveSheepRequest) => ({
      ...request,
      id,
      pregnancies: [],
    })),
    delete: vi.fn(async () => undefined),
    createPregnancy: vi.fn(async () => ({
      id: 1,
      matedOn: today(),
      expectedDeliveryOn: addDays(today(), 147),
      ramTag: '',
      status: 'PREGNANT' as const,
      lambedOn: null,
      lambCount: null,
      notes: '',
    })),
    updatePregnancy: vi.fn(async () => ({
      id: 1,
      matedOn: today(),
      expectedDeliveryOn: addDays(today(), 147),
      ramTag: '',
      status: 'PREGNANT' as const,
      lambedOn: null,
      lambCount: null,
      notes: '',
    })),
    deletePregnancy: vi.fn(async () => undefined),
  };
}

function makeSheep(id = 1): SheepRecord {
  return {
    id,
    tagNumber: `OV-${id}`,
    name: `Brebis ${id}`,
    breed: 'Barbarine',
    sex: 'EWE',
    birthDate: '2024-01-10',
    acquiredOn: '2024-02-01',
    weightKg: 42.5,
    lifeStatus: 'ACTIVE',
    healthStatus: 'GOOD',
    healthNotes: '',
    notes: '',
    pregnancies: [],
  };
}

function today(): string {
  return toIsoDate(new Date());
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return toIsoDate(value);
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
