import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { AuthService } from '../../auth.service';
import { HrmsApi, MoneyMovement } from '../hrms/hrms-api.service';
import { TrackingSystem } from './tracking-system';

describe('TrackingSystem / Bureau', () => {
  let fixture: ComponentFixture<TrackingSystem>;

  beforeEach(async () => {
    const api = {
      getPoolSummary: vi.fn(async () => ({ bureauTotal: 300, bankTotal: 100, companyTotal: 400 })),
      getUserSpendingTotals: vi.fn(async () => [
        { name: 'Sami', spendingTotal: 70 },
        { name: 'Zied', spendingTotal: 110 },
      ]),
      getSpendingDifference: vi.fn(async () => ({ difference: 40, highestSpender: 'Zied', bureauTotal: 300 })),
      getHistoricalSpendingSummary: vi.fn(async () => ({
        samiOutstanding: 50,
        ziedOutstanding: 20,
        difference: 30,
        highestSpender: 'Sami',
        closed: false,
        settledAmount: 0,
      })),
      getPersonalPocketSummary: vi.fn(async () => {
        const today = new Date().toISOString().slice(0, 10);
        const period = {
          periodStart: today,
          periodEnd: today,
          samiBalance: 90,
          ziedBalance: 70,
        };
        return {
          trackingStartedOn: '2024-06-16',
          samiBalance: 90,
          ziedBalance: 70,
          weekly: [period],
          monthly: [period],
          yearly: [period],
        };
      }),
      getMoneyMovements: vi.fn(async () => [
        movement(3, 'INFLOW', 'BUREAU_MONEY_IN', 'BUREAU', ''),
        movement(4, 'OUTFLOW', 'BUREAU_WITHDRAWAL', 'BUREAU', 'Retrait Bureau'),
        movement(5, 'OUTFLOW', 'USER_REIMBURSEMENT', 'BUREAU', 'Remboursement'),
        movement(6, 'OUTFLOW', 'WORKER_ADVANCE', 'BUREAU', 'Avance salarié'),
        movement(7, 'INFLOW', 'BANK_CHEQUE', 'BANK', 'Chèque Banque'),
        movement(8, 'INFLOW', 'PLATEAU_CARRIER_ADVANCE', 'BUREAU', 'Avance Plateau'),
        movement(9, 'INFLOW', 'PLATEAU_CARRIER_PAYMENT', 'BUREAU', 'Paiement Plateau'),
        movement(10, 'OUTFLOW', 'WORKER_PAYROLL', 'BUREAU', 'Salaire salarié'),
      ]),
      getTrackableMoneyMovements: vi.fn(async () => [
        { id: 1, direction: 'OUTFLOW', category: 'Spending', amount: 70, occurredOn: '2026-12-01', createdBy: 'Sami', description: 'Câble', moneyPool: 'BUREAU' },
        { id: 2, direction: 'OUTFLOW', category: 'Spending', amount: 110, occurredOn: '2026-12-02', createdBy: 'Zied', description: 'Pièces', moneyPool: 'BUREAU' },
      ] as MoneyMovement[]),
      createMoneyMovement: vi.fn(async (request) => request),
      createAncientExpense: vi.fn(async (request) => request),
      settleHistoricalSpendingDifference: vi.fn(async () => ({
        samiOutstanding: 20,
        ziedOutstanding: 20,
        difference: 0,
        highestSpender: null,
        closed: true,
        settledAmount: 30,
      })),
      addPoolEntry: vi.fn(async (pool, request) => request),
      withdrawPool: vi.fn(async (pool, request) => request),
      reimburseMyOutstandingExpenses: vi.fn(async (amount) => amount),
      updateMoneyMovement: vi.fn(async (_id, movementUpdate) => movementUpdate),
      deleteMoneyMovement: vi.fn(async () => undefined),
    };
    await TestBed.configureTestingModule({
      imports: [TrackingSystem],
      providers: [
        { provide: HrmsApi, useValue: api },
        { provide: AuthService, useValue: { user: signal({ id: 2, displayName: 'zied', email: 'zied@example.test', role: 'USER' }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TrackingSystem);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('shows the Bureau title, balance and two detail tabs', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Solde du Bureau');
    expect(element.textContent).toContain('300,00');
    expect(element.querySelectorAll('.bureau-tab')).toHaveLength(2);
    expect(element.textContent).not.toContain('Soldes personnels');
    expect(element.querySelector('.bureau-overview')).not.toBeNull();
  });

  it('shows the reimbursement action only for the highest spender', () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();
    expect(element.querySelector('.bureau-reimbursement-action button')?.textContent).toContain('Ajouter un remboursement');
    expect(element.querySelector('.bureau-reimbursement-action')?.previousElementSibling?.classList.contains('bureau-spending-difference')).toBe(true);
  });

  it('shows separate Bureau inflow and outflow summaries', () => {
    const element = fixture.nativeElement as HTMLElement;
    const metrics = element.querySelector('.bureau-metrics')?.textContent ?? '';
    expect(metrics).toContain('Total des entrées');
    expect(metrics).toContain('75,00 TND');
    expect(metrics).toContain('Total des sorties');
    expect(metrics).toContain('75,00 TND');
  });

  it('switches to the detail selected by each tab', () => {
    const element = fixture.nativeElement as HTMLElement;
    const tabs = element.querySelectorAll<HTMLButtonElement>('.bureau-tab');

    tabs[1].click();
    fixture.detectChanges();
    expect(element.querySelector('.bureau-overview')).toBeNull();
    expect(element.querySelectorAll('.bureau-users .bureau-user-card')).toHaveLength(2);
    expect(element.textContent).toContain('110,00');

    tabs[0].click();
    fixture.detectChanges();
    expect(element.querySelector('.bureau-history')).not.toBeNull();
  });

  it('shows each user log count and a detailed comparison', () => {
    const element = fixture.nativeElement as HTMLElement;
    const tabs = element.querySelectorAll<HTMLButtonElement>('.bureau-tab');

    tabs[1].click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.bureau-user-log-count')).toHaveLength(2);
    expect(element.querySelector('.bureau-users')?.textContent).toContain('Total des dépenses');
    expect(element.querySelectorAll('.bureau-user-card.highest-spender')).toHaveLength(1);
    expect(element.querySelector('.bureau-user-card.zied.highest-spender')).not.toBeNull();
    expect(element.querySelector('.bureau-high-spender-badge')?.textContent).toContain('A dépensé le plus');

    expect(element.querySelectorAll('.bureau-users .bureau-comparison-person')).toHaveLength(0);
    expect(element.querySelector('.bureau-reimbursement-note')?.textContent).toContain('40,00 TND');
    expect(element.querySelector('.bureau-debt-message')?.textContent).toContain(
      'L’entreprise doit rembourser 40,00 TND à Zied.',
    );
    expect(element.querySelector('.bureau-debt-recipient')?.textContent).toBe('Zied');
    expect(element.querySelector('.bureau-users')?.textContent).not.toContain('COMPARAISON PERSONNELLE');
    expect(element.querySelector('.bureau-users')?.textContent).not.toContain('Écart entre les dépenses');
    const differenceCard = element.querySelector('.bureau-spending-difference');
    const lastUserCard = element.querySelector('.bureau-user-card.zied');
    expect(differenceCard).not.toBeNull();
    expect(lastUserCard).not.toBeNull();
    expect(lastUserCard!.compareDocumentPosition(differenceCard!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('explains the effect of a Bureau operation in its dialog', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.bureau-actions button:first-child')?.textContent).toContain(
      'Ajouter de l’argent',
    );
    element.querySelector<HTMLButtonElement>('.bureau-actions button:first-child')?.click();
    fixture.detectChanges();
    const dialog = element.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Ajouter de l’argent');
    expect(dialog?.textContent).toContain('Le montant sera ajouté au solde du Bureau.');
  });

  it('saves the optional description for Bureau deposits', () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    element.querySelector<HTMLButtonElement>('.bureau-actions button:first-child')?.click();
    fixture.detectChanges();

    const amount = element.querySelector<HTMLInputElement>('.bureau-modal input[type="number"]')!;
    amount.value = '85';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const description = element.querySelector<HTMLInputElement>('.bureau-modal input[type="text"]')!;
    description.value = 'Vente comptoir';
    description.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();

    expect(api.addPoolEntry).toHaveBeenCalledWith(
      'BUREAU',
      expect.objectContaining({ amount: 85, description: 'Vente comptoir' }),
    );
  });

  it('saves a custom description for Bureau withdrawals', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    element.querySelector<HTMLButtonElement>('.bureau-actions button:last-child')?.click();
    fixture.detectChanges();

    const amount = element.querySelector<HTMLInputElement>('.bureau-modal input[type="number"]')!;
    amount.value = '45';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const description = element.querySelector<HTMLInputElement>('.bureau-modal input[type="text"]')!;
    description.value = 'Achat fournitures';
    description.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();

    expect(api.withdrawPool).toHaveBeenCalledWith(
      'BUREAU',
      expect.objectContaining({ amount: 45, description: 'Achat fournitures' }),
    );
  });

  it('shows only Bureau deposits, withdrawals and reimbursements in its history', () => {
    const element = fixture.nativeElement as HTMLElement;
    const history = element.querySelector('.bureau-history')?.textContent ?? '';
    expect(history).toContain('Ajout d’argent');
    expect(history).toContain('Retrait Bureau');
    expect(history).toContain('Remboursement');
    expect(history).toContain('Avance Plateau');
    expect(history).toContain('Paiement Plateau');
    expect(history).toContain('Salaire');
    expect(history).not.toContain('Avance salarié');
    expect(history).not.toContain('Chèque Banque');
    expect(element.querySelectorAll('.bureau-history li')).toHaveLength(6);
    for (const description of ['Avance Plateau', 'Paiement Plateau', 'Salaire']) {
      const row = [...element.querySelectorAll('.bureau-history li')].find((item) =>
        item.textContent?.includes(description),
      );
      expect(row?.querySelectorAll('button')).toHaveLength(0);
    }
  });

  it('uses a French label for operations without a description', () => {
    const element = fixture.nativeElement as HTMLElement;
    const row = [...element.querySelectorAll('.bureau-history li')].find((item) =>
      item.textContent?.includes('Ajout d’argent'),
    );
    row?.querySelector<HTMLButtonElement>('button:last-child')?.click();
    fixture.detectChanges();

    const dialog = element.querySelector('[role="dialog"]')?.textContent ?? '';
    expect(dialog).toContain('Ajout d’argent');
    expect(dialog).not.toContain('BUREAU_MONEY_IN');
  });

  it('confirms deletion of the current user’s spending before calling the API', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();

    const ownSpending = element.querySelector<HTMLButtonElement>(
      '.bureau-user-card.zied button[aria-label="Supprimer cette dépense"]',
    );
    expect(ownSpending).not.toBeNull();
    ownSpending!.click();
    fixture.detectChanges();
    expect(api.deleteMoneyMovement).not.toHaveBeenCalled();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Supprimer cette opération');

    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.deleteMoneyMovement).toHaveBeenCalledWith(2);
    expect(element.textContent).toContain('Mouvement supprimé.');
  });

  it('only shows deletion controls for own spending unless the user is Miled administrator', () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();
    const ziedCard = element.querySelector('.bureau-user-card.zied')!;
    const samiCard = element.querySelector('.bureau-user-card.sami')!;

    expect(ziedCard.querySelector('[aria-label="Supprimer cette dépense"]')).not.toBeNull();
    expect(samiCard.querySelector('[aria-label="Supprimer cette dépense"]')).toBeNull();
    expect(ziedCard.querySelector('[aria-label="Modifier cette dépense"]')).not.toBeNull();
    expect(samiCard.querySelector('[aria-label="Modifier cette dépense"]')).toBeNull();

    TestBed.inject(AuthService).user.set({
      id: 3,
      displayName: 'Miled',
      email: 'miled@stedimassi.local',
      role: 'ADMIN',
    });
    fixture.detectChanges();

    expect(samiCard.querySelector('[aria-label="Supprimer cette dépense"]')).not.toBeNull();
    expect(samiCard.querySelector('[aria-label="Modifier cette dépense"]')).not.toBeNull();
  });

  it('edits a Bureau withdrawal from its history row', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[0].click();
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>(
      '.bureau-history li:nth-child(2) button[aria-label="Modifier cette opération"]',
    )?.click();
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Modifier l’opération');

    const amount = element.querySelector<HTMLInputElement>('.bureau-modal input[type="number"]')!;
    amount.value = '45';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const description = element.querySelector<HTMLInputElement>('.bureau-modal input[type="text"]')!;
    description.value = 'Retrait corrigé';
    description.dispatchEvent(new Event('input', { bubbles: true }));
    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();

    expect(api.updateMoneyMovement).toHaveBeenCalledWith(4, expect.objectContaining({
      direction: 'OUTFLOW',
      category: 'BUREAU_WITHDRAWAL',
      amount: 45,
      description: 'Retrait corrigé',
    }));
  });

  it('records an ancient expense with a historical date from its separate action', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    TestBed.inject(AuthService).user.set({
      id: 3,
      displayName: 'Miled',
      email: 'miled@stedimassi.local',
      role: 'ADMIN',
    });
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>(
      '.bureau-user-card.zied .bureau-actions button:last-child',
    )?.click();
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Dépense passée de Zied');

    const amount = element.querySelector<HTMLInputElement>('.bureau-modal input[type="number"]')!;
    amount.value = '45';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const date = element.querySelector<HTMLInputElement>('.bureau-modal input[type="date"]')!;
    expect(date.value).toBe('2024-06-15');
    expect(date.max).toBe('2024-06-15');
    date.value = '2024-06-15';
    date.dispatchEvent(new Event('input', { bubbles: true }));
    const description = element.querySelector<HTMLInputElement>('.bureau-modal input[type="text"]')!;
    description.value = 'Ancien achat';
    description.dispatchEvent(new Event('input', { bubbles: true }));

    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();

    expect(api.createAncientExpense).toHaveBeenCalledWith({
      memberName: 'Zied',
      amount: 45,
      occurredOn: '2024-06-15',
      description: 'Ancien achat',
    });
    expect(api.createMoneyMovement).not.toHaveBeenCalled();
  });

  it('rejects an old-expense date on the pocket tracking start date', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    TestBed.inject(AuthService).user.set({
      id: 3,
      displayName: 'Miled',
      email: 'miled@stedimassi.local',
      role: 'ADMIN',
    });
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>(
      '.bureau-user-card.sami .bureau-actions button:first-child',
    )?.click();
    fixture.detectChanges();

    const amount = element.querySelector<HTMLInputElement>('.bureau-modal input[type="number"]')!;
    amount.value = '45';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const date = element.querySelector<HTMLInputElement>('.bureau-modal input[type="date"]')!;
    date.value = '2024-06-16';
    date.dispatchEvent(new Event('input', { bubbles: true }));
    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent)
      .toContain('La date doit précéder le début du suivi des soldes personnels.');
    expect(api.createAncientExpense).not.toHaveBeenCalled();
  });

  it('lets an administrator delete an old expense after the historical period is closed', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    const auth = TestBed.inject(AuthService);
    const existingLogs = await api.getTrackableMoneyMovements();
    vi.mocked(api.getTrackableMoneyMovements).mockResolvedValue([
      ...existingLogs,
      movement(12, 'OUTFLOW', 'ANCIENNE_DEPENSE', 'BUREAU', 'Dépense passée'),
    ]);
    vi.mocked(api.getHistoricalSpendingSummary).mockResolvedValue({
      samiOutstanding: 0,
      ziedOutstanding: 0,
      difference: 0,
      highestSpender: null,
      closed: true,
      settledAmount: 30,
    });
    auth.user.set({
      id: 3,
      displayName: 'Miled',
      email: 'miled@stedimassi.local',
      role: 'ADMIN',
    });
    fixture.componentInstance.ngOnInit();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();

    const oldExpense = [...element.querySelectorAll('.bureau-user-card.sami li')].find((row) =>
      row.textContent?.includes('Dépense passée'),
    );
    expect(oldExpense?.querySelector('[aria-label="Modifier cette dépense"]')).toBeNull();
    const deleteButton = oldExpense?.querySelector<HTMLButtonElement>(
      '[aria-label="Supprimer cette dépense"]',
    );
    expect(deleteButton).not.toBeNull();
    deleteButton!.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();

    expect(api.deleteMoneyMovement).toHaveBeenCalledWith(12);
  });

  it('shows old-expense actions only to administrators and settles them without a cash amount field', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const api = TestBed.inject(HrmsApi);
    const auth = TestBed.inject(AuthService);
    element.querySelectorAll<HTMLButtonElement>('.bureau-tab')[1].click();
    fixture.detectChanges();
    expect(element.textContent).not.toContain('Ajouter une dépense passée');
    expect(element.textContent).not.toContain('Régler l’écart des anciennes dépenses');

    auth.user.set({
      id: 3,
      displayName: 'Miled',
      email: 'miled@stedimassi.local',
      role: 'ADMIN',
    });
    fixture.detectChanges();
    expect(element.querySelectorAll('.bureau-user-card .bureau-actions button')).toHaveLength(3);

    element.querySelector<HTMLButtonElement>(
      '.bureau-user-card.sami .bureau-actions button:last-child',
    )?.click();
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain(
      'Cette action règle la différence des anciennes dépenses sans modifier le solde du Bureau ni les soldes personnels.',
    );
    expect(element.querySelector('.bureau-modal input[type="number"]')).toBeNull();
    element.querySelector<HTMLButtonElement>('.bureau-modal-actions button:last-child')?.click();
    await fixture.whenStable();

    expect(api.settleHistoricalSpendingDifference).toHaveBeenCalledOnce();
  });
});

function movement(
  id: number,
  direction: 'INFLOW' | 'OUTFLOW',
  category: string,
  moneyPool: 'BUREAU' | 'BANK',
  description: string,
): MoneyMovement {
  return {
    id,
    direction,
    category,
    moneyPool,
    workerId: null,
    workerName: null,
    amount: 25,
    occurredOn: '2026-12-01',
    description,
    createdBy: 'Sami',
    advanceId: null,
    reimbursedOn: null,
    reimbursedBy: null,
  };
}
