import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { vi } from 'vitest';
import { AuthService, UserIdentity } from '../../auth.service';
import {
  HrmsApi,
  MoneyMovement,
  MoneyMovementRequest,
  MoneyReimbursementEvent,
} from '../hrms/hrms-api.service';
import { TrackingSystem } from './tracking-system';

describe('TrackingSystem', () => {
  let fixture: ComponentFixture<TrackingSystem>;
  let api: ReturnType<typeof createApi>;
  let signedInUser: WritableSignal<UserIdentity | null>;

  beforeEach(async () => {
    signedInUser = signal({ id: 1, displayName: 'Sami', email: 'sami@example.test' });
    api = createApi(() => signedInUser()?.displayName ?? '');
    await TestBed.configureTestingModule({
      imports: [TrackingSystem],
      providers: [
        { provide: HrmsApi, useValue: api },
        { provide: AuthService, useValue: { user: signedInUser } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TrackingSystem);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('shows each member’s total spending and who owes the difference', () => {
    const element = fixture.nativeElement as HTMLElement;
    const samiCard = element.querySelector('.tracking-member-card-sami') as HTMLElement;
    const ziedCard = element.querySelector('.tracking-member-card-zied') as HTMLElement;

    expect(api.getTrackableMoneyMovements).toHaveBeenCalledOnce();
    expect(element.querySelectorAll('.tracking-member-card')).toHaveLength(2);
    expect(samiCard.querySelector('.tracking-member-due strong')?.textContent).toContain('70,00');
    expect(ziedCard.querySelector('.tracking-member-due strong')?.textContent).toContain('110,00');
    expect(element.querySelector('.tracking-total-due')?.textContent).toContain('40,00');
    expect(element.querySelector('.tracking-total-due')?.textContent).toContain('Zied');
    expect(element.querySelector('.tracking-total-due')?.textContent).toContain('STE DIMASSI');
    expect(element.querySelector('.tracking-total-due')?.textContent).toContain('Zied');
    expect(element.querySelectorAll('.tracking-settle-button')).toHaveLength(0);
    expect(element.querySelector('.tracking-purchase-row')).toBeNull();
    expect(element.querySelector('.tracking-detail-panel')).toBeNull();
    expect(element.querySelector('.tracking-expense-table-wrap')?.textContent).toContain(
      'Plein de carburant',
    );

  });

  it('lets the highest spender confirm STE DIMASSI’s payment', async () => {
    signedInUser.set({ id: 2, displayName: 'Zied', email: 'zied@example.test' });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const settleButton = element.querySelector<HTMLButtonElement>('.tracking-settle-button')!;

    settleButton.click();
    fixture.detectChanges();
    expect(element.querySelector('.tracking-settlement-confirmation')).not.toBeNull();
    expect(api.reimburseMyOutstandingExpenses).not.toHaveBeenCalled();

    const amountInput = element.querySelector<HTMLInputElement>(
      '.tracking-settlement-amount input',
    )!;
    amountInput.value = '25';
    amountInput.dispatchEvent(new Event('input', { bubbles: true }));

    (element.querySelector('.tracking-confirm-pay') as HTMLButtonElement).click();
    fixture.detectChanges();

    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.reimburseMyOutstandingExpenses).toHaveBeenCalledWith(25);
    expect(element.querySelector('.tracking-total-due h2')?.textContent?.trim()).toBe('15,00');
    expect(
      element.querySelector('.tracking-member-card-sami')?.textContent,
    ).toContain('70,00');
    expect(
      element.querySelector('.tracking-member-card-zied')?.textContent,
    ).toContain('85,00');
    expect(element.querySelector('.tracking-settle-button')).not.toBeNull();
  });

  it('shows zero spending when reimbursement records exceed missing expenses', async () => {
    api.getTrackableMoneyMovements.mockResolvedValue([]);
    api.getMoneyReimbursements.mockResolvedValue([
      {
        id: 1,
        memberName: 'Sami',
        amount: 70,
        reimbursedOn: todayIso(),
        reimbursedBy: 'Sami',
      },
      {
        id: 2,
        memberName: 'Zied',
        amount: 50,
        reimbursedOn: todayIso(),
        reimbursedBy: 'Zied',
      },
    ]);
    const component = fixture.componentInstance as unknown as {
      loadSpendingData(): Promise<void>;
    };
    await component.loadSpendingData();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.tracking-member-card-sami')?.textContent).toContain('0,00');
    expect(element.querySelector('.tracking-member-card-zied')?.textContent).toContain('0,00');
    expect(element.querySelector('.tracking-total-due h2')?.textContent?.trim()).toBe('0,00');
  });

  it('filters the expense list by member and purchase date', () => {
    const element = fixture.nativeElement as HTMLElement;
    const memberFilter = element.querySelector(
      '.tracking-expense-filters select',
    ) as HTMLSelectElement;
    memberFilter.value = 'Zied';
    memberFilter.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    let rows = element.querySelectorAll('.tracking-expense-table-wrap tbody tr');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Achat confidentiel');

    const fromDate = element.querySelector(
      '.tracking-expense-filters input[type="date"]',
    ) as HTMLInputElement;
    fromDate.value = '2026-11-03';
    fromDate.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.querySelector('.tracking-filter-error')).toBeNull();
    expect(element.querySelector('.tracking-empty-filter')).not.toBeNull();

    (element.querySelector('.tracking-filter-reset') as HTMLButtonElement).click();
    fixture.detectChanges();
    rows = element.querySelectorAll('.tracking-expense-table-wrap tbody tr');
    expect(rows).toHaveLength(3);
  });

  it('lets Zied add an expense and updates the total', async () => {
    signedInUser.set({ id: 2, displayName: 'Zied', email: 'zied@example.test' });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const ziedCard = element.querySelector('.tracking-member-card-zied') as HTMLElement;
    (element.querySelector('.tracking-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const category = element.querySelector('.tracking-buy-fields input[type="text"]') as HTMLInputElement;
    category.value = 'Fournitures';
    category.dispatchEvent(new Event('input'));
    const amount = element.querySelector('.tracking-buy-fields input[type="number"]') as HTMLInputElement;
    amount.value = '25';
    amount.dispatchEvent(new Event('input'));
    const description = element.querySelector(
      '.tracking-buy-description input',
    ) as HTMLInputElement;
    description.value = 'Rouleau de câble';
    description.dispatchEvent(new Event('input'));

    (element.querySelector('.tracking-buy-form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.createMoneyMovement).toHaveBeenCalledWith({
      direction: 'OUTFLOW',
      category: 'Fournitures',
      amount: 25,
      occurredOn: todayIso(),
      description: 'Rouleau de câble',
    });

    expect(api.getTrackableMoneyMovements).toHaveBeenCalledTimes(2);
    expect(element.querySelector('.tracking-member-card-zied')?.textContent).toContain('135,00');
  });

  it('defaults new tracking expenses to the Garage category', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.tracking-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const category = element.querySelector<HTMLInputElement>(
      '.tracking-buy-fields input[type="text"]',
    )!;
    expect(category.value).toBe('Garage');
  });

  it('deletes only the current user’s expense', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const element = fixture.nativeElement as HTMLElement;
    const deleteButtons = element.querySelectorAll('.tracking-delete-button');

    expect(deleteButtons).toHaveLength(2);
    (deleteButtons[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(api.deleteMoneyMovement).toHaveBeenCalledWith(2);
    expect(api.getTrackableMoneyMovements).toHaveBeenCalledTimes(2);
    expect(element.querySelectorAll('.tracking-expense-table-wrap tbody tr')).toHaveLength(2);
    confirmSpy.mockRestore();
  });
});

function createApi(getSignedInName: () => string) {
  const movements: MoneyMovement[] = [
    makeMovement(1, 'Sami', 50, null),
    makeMovement(2, 'Sami', 20, '2026-10-12'),
    makeMovement(3, 'Zied', 110, null, 'Achat confidentiel'),
  ];
  const reimbursements: MoneyReimbursementEvent[] = [];
  return {
    getTrackableMoneyMovements: vi.fn(async () => [...movements]),
    getMoneyReimbursements: vi.fn(async () => [...reimbursements]),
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
        createdBy: getSignedInName(),
        advanceId: null,
        reimbursedOn: null,
        reimbursedBy: null,
      };
      movements.push(movement);
      return movement;
    }),
    deleteMoneyMovement: vi.fn(async (id: number) => {
      const index = movements.findIndex((movement) => movement.id === id);
      if (index >= 0) movements.splice(index, 1);
    }),
    reimburseMyOutstandingExpenses: vi.fn(async (amount: number) => {
      const event: MoneyReimbursementEvent = {
        id: reimbursements.length + 1,
        memberName: getSignedInName(),
        amount,
        reimbursedOn: todayIso(),
        reimbursedBy: getSignedInName(),
      };
      reimbursements.push(event);
      return event;
    }),
  };
}

function makeMovement(
  id: number,
  createdBy: string,
  amount: number,
  reimbursedOn: string | null,
  description = 'Plein de carburant',
): MoneyMovement {
  return {
    id,
    direction: 'OUTFLOW',
    category: 'Carburant',
    workerId: null,
    workerName: null,
    amount,
    occurredOn: '2026-11-02',
    description,
    createdBy,
    advanceId: null,
    reimbursedOn,
    reimbursedBy: reimbursedOn ? 'Sami' : null,
  };
}

function todayIso(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}
