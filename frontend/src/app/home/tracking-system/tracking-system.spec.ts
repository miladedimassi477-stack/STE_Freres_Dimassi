import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { vi } from 'vitest';
import { AuthService, UserIdentity } from '../../auth.service';
import {
  HrmsApi,
  MoneyMovement,
  MoneyMovementRequest,
  MoneyReimbursementEvent,
  MoneyReimbursementResult,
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

  it('records a partial reimbursement and keeps the remaining balance due', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const samiCard = element.querySelector('.tracking-member-card-sami') as HTMLElement;
    const ziedCard = element.querySelector('.tracking-member-card-zied') as HTMLElement;

    expect(api.getTrackableMoneyMovements).toHaveBeenCalledOnce();
    expect(api.getMoneyReimbursements).toHaveBeenCalledOnce();
    expect(element.querySelectorAll('.tracking-member-card')).toHaveLength(2);
    expect(samiCard.querySelector('.tracking-member-due strong')?.textContent).toContain('50,00');
    expect(samiCard.querySelector('.tracking-member-totals dd')?.textContent).toContain('20,00');
    expect(samiCard.textContent).toContain('12 oct. 2026');
    expect(ziedCard.querySelector('.tracking-member-due strong')?.textContent).toContain('110,00');
    expect(element.querySelector('.tracking-total-due')?.textContent).toContain('160,00');
    expect(element.querySelectorAll('.tracking-reimburse-button')).toHaveLength(1);
    expect(ziedCard.textContent).toContain('Seul Zied peut confirmer');
    expect(element.querySelector('.tracking-purchase-row')).toBeNull();
    expect(element.querySelector('.tracking-detail-panel')).toBeNull();
    expect(element.querySelector('.tracking-expense-table-wrap')?.textContent).toContain(
      'Plein de carburant',
    );

    const reimbursementInput = samiCard.querySelector(
      '.tracking-reimbursement-amount input',
    ) as HTMLInputElement;
    reimbursementInput.value = '51';
    reimbursementInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(samiCard.querySelector('.tracking-reimburse-button')).toHaveProperty(
      'disabled',
      true,
    );

    reimbursementInput.value = '15';
    reimbursementInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (samiCard.querySelector('.tracking-reimburse-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.reimburseMyOutstandingExpenses).toHaveBeenCalledWith(15);
    expect(samiCard.querySelector('.tracking-member-due strong')?.textContent).toContain('35,00');
    expect(samiCard.querySelector('.tracking-member-totals dd')?.textContent).toContain('35,00');
    expect(element.querySelector('.tracking-total-due')?.textContent).toContain('145,00');
    expect(element.querySelector('.tracking-message-success')?.textContent).toContain(
      'Reste à rembourser : 35,00',
    );
    expect(ziedCard.textContent).toContain('110,00');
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

  it('lets Zied confirm Zied’s own balance and preserves expense entry', async () => {
    signedInUser.set({ id: 2, displayName: 'Zied', email: 'zied@example.test' });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const ziedCard = element.querySelector('.tracking-member-card-zied') as HTMLElement;
    expect(ziedCard.querySelector('.tracking-reimburse-button')).not.toBeNull();
    expect(
      element.querySelector('.tracking-member-card-sami')?.querySelector('.tracking-reimburse-button'),
    ).toBeNull();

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

  it('deletes only the current user’s unreimbursed expense', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const element = fixture.nativeElement as HTMLElement;
    const deleteButtons = element.querySelectorAll('.tracking-delete-button');

    expect(deleteButtons).toHaveLength(1);
    (deleteButtons[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(api.deleteMoneyMovement).toHaveBeenCalledWith(1);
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
  const reimbursements: MoneyReimbursementEvent[] = [
    {
      id: 1,
      memberName: 'Sami',
      amount: 20,
      reimbursedOn: '2026-10-12',
      reimbursedBy: 'Sami',
    },
  ];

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
    reimburseMyOutstandingExpenses: vi.fn(async (amount: number): Promise<MoneyReimbursementResult> => {
      const memberName = getSignedInName();
      const reimbursedOn = todayIso();
      const spent = movements
        .filter((movement) => movement.createdBy.toLowerCase() === memberName.toLowerCase())
        .reduce((total, movement) => total + movement.amount, 0);
      const alreadyReimbursed = reimbursements
        .filter((event) => event.memberName.toLowerCase() === memberName.toLowerCase())
        .reduce((total, event) => total + event.amount, 0);
      const event: MoneyReimbursementResult = {
        id: reimbursements.length + 1,
        memberName,
        amount,
        reimbursedOn,
        reimbursedBy: memberName,
        remainingAmount: spent - alreadyReimbursed - amount,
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
