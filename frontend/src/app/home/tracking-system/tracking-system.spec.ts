import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { HrmsApi, MoneyMovement, MoneyMovementRequest } from '../hrms/hrms-api.service';
import { TrackingSystem } from './tracking-system';

describe('TrackingSystem', () => {
  let fixture: ComponentFixture<TrackingSystem>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [TrackingSystem],
      providers: [{ provide: HrmsApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(TrackingSystem);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('offers fast add access and includes purchases in totals immediately', async () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(api.getMoneyMovements).toHaveBeenCalledWith(
      `${monthKey(new Date())}-01`,
      monthEnd(monthKey(new Date())),
    );
    expect(element.querySelector('.tracking-empty-ledger')).not.toBeNull();

    (element.querySelector('.tracking-floating-add') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element.querySelector('.tracking-buy-form')).not.toBeNull();

    const category = element.querySelector('.tracking-buy-fields input[type="text"]') as HTMLInputElement;
    category.value = 'Fournitures du garage';
    category.dispatchEvent(new Event('input'));

    const amount = element.querySelector('.tracking-buy-fields input[type="number"]') as HTMLInputElement;
    amount.value = '68';
    amount.dispatchEvent(new Event('input'));

    const description = element.querySelector(
      '.tracking-buy-description input',
    ) as HTMLInputElement;
    description.value = 'Boîtes de visserie';
    description.dispatchEvent(new Event('input'));

    const form = element.querySelector('.tracking-buy-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.createMoneyMovement).toHaveBeenCalledWith({
      direction: 'OUTFLOW',
      category: 'Fournitures du garage',
      amount: 68,
      occurredOn: todayIso(),
      description: 'Boîtes de visserie',
    });
    expect(element.querySelector('.tracking-message-success')?.textContent).toContain('enregistré');
    expect(element.querySelector('.tracking-purchase-row')?.textContent).toContain('Mila');
    expect(element.querySelector('.tracking-purchase-row')?.textContent).toContain(
      'Boîtes de visserie',
    );
    expect(element.querySelector('.tracking-purchase-row')?.textContent).not.toContain('valider');
    expect(element.querySelector('.tracking-metric-spent')?.textContent).toContain('68,00');
    expect(element.querySelector('.tracking-floating-add')).not.toBeNull();
  });
});

function createApi() {
  const movements: MoneyMovement[] = [];
  return {
    getMoneyMovements: vi.fn(async (from: string, to: string) =>
      movements.filter((movement) => movement.occurredOn >= from && movement.occurredOn <= to),
    ),
    createMoneyMovement: vi.fn(async (request: MoneyMovementRequest) => {
      const movement: MoneyMovement = {
        id: movements.length + 1,
        direction: request.direction,
        category: request.category,
        workerId: null,
        workerName: null,
        amount: request.amount,
        occurredOn: request.occurredOn,
        description: request.description,
        createdBy: 'Mila',
        advanceId: null,
      };
      movements.push(movement);
      return movement;
    }),
  };
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function todayIso(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function monthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(year, monthNumber, 0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}
