import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { HomeDashboard } from './home-dashboard';
import {
  Advance,
  HrmsApi,
  MoneyMovement,
  MoneyMovementRequest,
  Payment,
  Worker,
} from './hrms/hrms-api.service';
import {
  IsuzuApi,
  IsuzuDashboard,
  IsuzuInvoice,
  IsuzuVehicle,
} from './isuzu/isuzu-api.service';

describe('HomeDashboard', () => {
  let fixture: ComponentFixture<HomeDashboard>;
  let api: ReturnType<typeof createApi>;
  let isuzuApi: ReturnType<typeof createIsuzuApi>;

  beforeEach(async () => {
    api = createApi();
    isuzuApi = createIsuzuApi();
    await TestBed.configureTestingModule({
      imports: [HomeDashboard],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: HrmsApi, useValue: api },
        { provide: IsuzuApi, useValue: isuzuApi },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomeDashboard);
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('shows month-filtered workforce, attendance, advances, payments, and weekly activity', () => {
    const element = fixture.nativeElement as HTMLElement;
    const month = monthKey(new Date());
    const weekStarts = getMonthWeekStarts(month);
    const financeText = element.querySelector('#company-finance-analytics')?.textContent ?? '';
    const hrmsText = element.querySelector('#hrms-analytics')?.textContent ?? '';
    const isuzuText = element.querySelector('#isuzu-analytics')?.textContent ?? '';
    const trackingText = element.querySelector('#tracking-analytics')?.textContent ?? '';

    expect(element.querySelector('.quick-finance-actions')).not.toBeNull();
    expect(element.querySelector('.quick-finance-actions')?.parentElement).toBe(
      element.querySelector('.welcome-card'),
    );
    expect(element.querySelector('.welcome-portrait img')?.getAttribute('src')).toBe(
      '/pictures/bab-mouhamed.jpg',
    );
    expect(element.querySelector('.welcome-portrait figcaption')?.textContent).toContain(
      'yarhem lousif',
    );
    const quickFinanceButtons = [...element.querySelectorAll('.quick-finance-button')];
    expect(quickFinanceButtons).toHaveLength(3);
    expect(quickFinanceButtons[0].textContent).toContain('Ajouter une dépense');
    expect(quickFinanceButtons[1].textContent).toContain('Retirer de l’argent');
    expect(element.querySelector('.company-finance-heading .finance-actions')).toBeNull();
    expect(element.querySelectorAll('.analytics-card')).toHaveLength(4);
    expect(element.querySelectorAll('.analytics-card > summary')).toHaveLength(4);
    expect(element.querySelector('#company-finance-analytics')?.parentElement).toBe(
      element.querySelector('#hrms-analytics')?.parentElement,
    );
    expect(api.getWorkers).toHaveBeenCalledTimes(weekStarts.length);
    expect(api.getAdvances).toHaveBeenCalledTimes(2);
    expect(api.getPayments).toHaveBeenCalledTimes(2);
    expect(api.getMoneyMovements).toHaveBeenCalledWith(month + '-01', monthEnd(month));
    expect(api.getMoneyMovements).toHaveBeenCalledWith(
      `${month.slice(0, 4)}-01-01`,
      `${month.slice(0, 4)}-12-31`,
    );
    expect(api.getTrackableMoneyMovements).toHaveBeenCalled();
    expect(isuzuApi.getDashboard).toHaveBeenCalledWith(month + '-01', monthEnd(month));
    expect(financeText).toContain('Finances de l’entreprise');
    expect(financeText).toContain('Dépenses ce mois');
    expect(financeText).toContain('400,00');
    expect(financeText).toContain('Vente client');
    expect(financeText).toContain(formatAmount(1000));
    expect(financeText).toContain('700,00');
    expect(hrmsText).toContain('Effectif actif actuel');
    expect(hrmsText).toContain('Amina Ben Ali');
    expect(hrmsText).toContain('1,5 j');
    expect(hrmsText).toContain('Présences saisies');
    expect(hrmsText).toContain('50 %');
    expect(hrmsText).toContain('Avance moyenne / semaine');
    expect(hrmsText).toContain(formatAmount(100 / weekStarts.length));
    expect(hrmsText).toContain('Avances moyennes par jour de travail');
    expect(element.querySelectorAll('.hrms-advance-day-averages > div span')).toHaveLength(6);
    const firstWorkingDay = workingDaysInMonth(month)[0];
    const firstDayIndex = (new Date(`${firstWorkingDay}T12:00:00`).getDay() + 6) % 7;
    const dayAverage = element.querySelectorAll('.hrms-advance-day-averages > div span')[firstDayIndex];
    expect(dayAverage.textContent).toContain(formatAmount(100 / weekStarts.length));
    expect(hrmsText).toContain('Salaires payés');
    expect(hrmsText).toContain('300,00');
    expect(hrmsText).toContain('Avances à récupérer');
    expect(hrmsText).toContain('90,00');
    expect(hrmsText).toContain('25,00');
    expect(element.querySelectorAll('.hrms-week-row')).toHaveLength(weekStarts.length);
    expect(isuzuText).toContain('Dans le parc');
    expect(isuzuText).toContain('En attente de paiement');
    expect(isuzuText).toContain('Reste total à encaisser');
    expect(isuzuText).toContain('Encaissé ce mois');
    expect(element.querySelector('#isuzu-analytics .isuzu-vehicle-panel')).toBeNull();
    expect(element.querySelector('#isuzu-analytics .isuzu-check-panel')).toBeNull();
    expect(element.querySelector('#isuzu-analytics .isuzu-check-history')).toBeNull();
    expect(isuzuText).not.toContain('Ajouter un véhicule');
    expect(isuzuText).not.toContain('Ajouter un chèque');
    expect(isuzuText).not.toContain('Interventions');
    expect(trackingText).toContain('Banque');
    expect(trackingText).not.toContain('Bureau');
    expect(trackingText).toContain('Retraits et entrées par personne');
    expect(trackingText).not.toContain('Dépensé au total');
    expect(trackingText).not.toContain('Retraits Bureau');
    expect(trackingText).not.toContain('Entrée Bureau');
    expect(trackingText).toContain('Retraits de la Banque');
    expect(trackingText).toContain('Sami');
    const memberCharts = [
      ...element.querySelectorAll('.home-tracking-member-breakdown-row'),
    ];
    expect(
      memberCharts.find((row) => row.textContent?.includes('Sami'))?.textContent,
    ).toContain('Retraits de la Banque0,00');
    expect(
      memberCharts.find((row) => row.textContent?.includes('Zied'))?.textContent,
    ).toContain('Entrée Banque : 60,00');
    expect(
      memberCharts.find((row) => row.textContent?.includes('Zied'))?.textContent,
    ).not.toContain('Plein Zied');
    expect(trackingText).not.toContain('Worker advance');
    expect(trackingText).not.toContain('Ancien plein');
    const weeklyWages = [...element.querySelectorAll('.hrms-week-payroll')];
    expect(weeklyWages).toHaveLength(weekStarts.length);
    expect(weeklyWages.some((row) => row.textContent?.includes('Salaires payés aux travailleurs'))).toBe(
      true,
    );
    expect(weeklyWages.some((row) => row.textContent?.includes('300,00'))).toBe(true);
    expect(element.querySelector('.hrms-worker-table')?.textContent).toContain('Archive');
    expect(financeText.replace(/\s/g, '')).toContain('Netdesmouvements700,00');

    const workerRow = [...element.querySelectorAll('.hrms-worker-table tbody tr')].find((row) =>
      row.textContent?.includes('Amina Ben Ali'),
    );
    expect(workerRow?.textContent).toContain('50 %');
    expect(workerRow?.textContent).toContain('1 complètes');
    expect(workerRow?.textContent).toContain('1 demi-journées');
    expect(workerRow?.textContent).toContain('1 règlement(s)');
    expect(workerRow?.querySelectorAll('td')).toHaveLength(11);
    expect(workerRow?.querySelectorAll('td')[4 + firstDayIndex]?.textContent).toContain(
      formatAmount(100),
    );
  });

  it('shows annual finance summaries and all twelve monthly chart groups', () => {
    const element = fixture.nativeElement as HTMLElement;
    const annualPanel = element.querySelector('.annual-finance-panel');

    expect(annualPanel).not.toBeNull();
    expect(annualPanel?.textContent).toContain('Entrées enregistrées');
    expect(annualPanel?.textContent).toContain('Sorties totales');
    expect(annualPanel?.textContent).toContain('Résultat net');
    expect(annualPanel?.querySelectorAll('.annual-chart-month')).toHaveLength(12);
    expect(annualPanel?.querySelector('.annual-monthly-details table tbody tr')).not.toBeNull();
    expect(
      (annualPanel?.querySelector('#annual-finance-year') as HTMLInputElement).value,
    ).toBe(String(new Date().getFullYear()));
  });

  it('keeps annual and monthly analytics aligned when either period changes', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const yearInput = element.querySelector('#annual-finance-year') as HTMLInputElement;
    const isuzuMonthInput = element.querySelector(
      '.isuzu-month-picker input',
    ) as HTMLInputElement;
    const currentYear = new Date().getFullYear();
    const previousYear = currentYear - 1;
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');

    yearInput.value = String(previousYear);
    yearInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(
      (element.querySelector('.hrms-month-selector input') as HTMLInputElement).value,
    ).toBe(`${previousYear}-${currentMonth}`);
    expect(isuzuMonthInput.value).toBe(`${previousYear}-${currentMonth}`);

    const earlierYearMonth = `${currentYear - 2}-07`;
    const monthInput = element.querySelector('.hrms-month-selector input') as HTMLInputElement;
    monthInput.value = earlierYearMonth;
    monthInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(yearInput.value).toBe(String(currentYear - 2));
    expect(isuzuMonthInput.value).toBe(earlierYearMonth);
    expect(element.querySelector('.annual-chart-section')?.textContent).toContain(
      `en ${currentYear - 2}`,
    );
    expect(api.getMoneyMovements).toHaveBeenCalledWith(
      `${earlierYearMonth}-01`,
      monthEnd(earlierYearMonth),
    );
    expect(api.getMoneyMovements).toHaveBeenCalledWith(
      `${currentYear - 2}-01-01`,
      `${currentYear - 2}-12-31`,
    );
    expect(isuzuApi.getDashboard).toHaveBeenCalledWith(
      `${earlierYearMonth}-01`,
      monthEnd(earlierYearMonth),
    );

    const isuzuSelectedMonth = `${currentYear - 3}-04`;
    isuzuMonthInput.value = isuzuSelectedMonth;
    isuzuMonthInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(yearInput.value).toBe(String(currentYear - 3));
    expect(
      (element.querySelector('.hrms-month-selector input') as HTMLInputElement).value,
    ).toBe(isuzuSelectedMonth);
  });

  it('does not expose personal spending logs in company transaction filters', () => {
    const element = fixture.nativeElement as HTMLElement;
    const month = monthKey(new Date());
    const weekStart = getWeekStart(monthEnd(month));
    const filter = element.querySelector('#finance-week-filter') as HTMLSelectElement;

    filter.value = weekStart;
    filter.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const transactions = [...element.querySelectorAll('.finance-transaction')];
    expect(transactions).toHaveLength(0);
    expect(element.querySelector('.finance-entry-count')?.textContent).toContain('0 mouvement');
  });

  it('records an income entry through the company ledger form', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(false);
    (element.querySelector('.quick-finance-income') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);

    const amount = element.querySelector(
      '.money-movement-form input[type="number"]',
    ) as HTMLInputElement;
    amount.value = '275';
    amount.dispatchEvent(new Event('input'));
    const description = element.querySelector(
      '.money-movement-description input',
    ) as HTMLInputElement;
    description.value = 'Règlement client';
    description.dispatchEvent(new Event('input'));
    const form = element.querySelector('.money-movement-form') as HTMLFormElement;
    expect(form.classList.contains('money-movement-form-income')).toBe(true);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.addPoolEntry).toHaveBeenCalledWith('BUREAU', {
      amount: 275,
      occurredOn: expect.any(String),
      description: 'Règlement client',
    });

    expect(dialog.open).toBe(false);
    expect(element.querySelector('.finance-feedback')?.textContent).toContain(
      'Entrée enregistrée',
    );
  });

  it('opens a personal spending popup and records the entered amount', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector('dialog') as HTMLDialogElement;
    (element.querySelector('.quick-finance-spending') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(dialog.open).toBe(true);
    expect(element.querySelector('#movement-dialog-title')?.textContent).toContain(
      'Ajouter une dépense',
    );
    expect(element.querySelector('.money-movement-form select')).toBeNull();

    const amount = element.querySelector(
      '.money-movement-form input[type="number"]',
    ) as HTMLInputElement;
    amount.value = '68';
    amount.dispatchEvent(new Event('input'));
    const description = element.querySelector(
      '.money-movement-description input',
    ) as HTMLInputElement;
    description.value = 'Achat de fournitures';
    description.dispatchEvent(new Event('input'));
    const form = element.querySelector('.money-movement-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.createMoneyMovement).toHaveBeenCalledWith({
      direction: 'OUTFLOW',
      category: 'Spending',
      amount: 68,
      occurredOn: expect.any(String),
      description: 'Achat de fournitures',
    });
    expect(dialog.open).toBe(false);
  });

  it('records an expense immediately in monthly finance totals', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector('dialog') as HTMLDialogElement;
    (element.querySelector('.quick-finance-expense') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);

    const amount = element.querySelector(
      '.money-movement-form input[type="number"]',
    ) as HTMLInputElement;
    amount.value = '68';
    amount.dispatchEvent(new Event('input'));
    const description = element.querySelector(
      '.money-movement-description input',
    ) as HTMLInputElement;
    description.value = 'Achat de fournitures';
    description.dispatchEvent(new Event('input'));
    const form = element.querySelector('.money-movement-form') as HTMLFormElement;
    expect(form.classList.contains('money-movement-form-expense')).toBe(true);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.withdrawPool).toHaveBeenCalledWith('BUREAU', {
      amount: 68,
      occurredOn: expect.any(String),
      description: 'Achat de fournitures',
    });
    expect(dialog.open).toBe(false);
    expect(element.querySelector('#company-finance-analytics')?.textContent).toContain('468,00');
    expect(element.querySelector('#company-finance-analytics')?.textContent).toContain(
      'Achat de fournitures',
    );
    expect(element.querySelector('#company-finance-analytics')?.textContent).not.toContain('À valider');
    expect(element.querySelector('.finance-feedback')?.textContent).toContain(
      'Retrait enregistré',
    );
  });

  it('reloads HRMS analytics when a different month is selected', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input[type="month"]') as HTMLInputElement;
    const previousMonth = previousMonthKey(monthKey(new Date()));
    const callCountBeforeChange = api.getWorkers.mock.calls.length;

    input.value = previousMonth;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.getWorkers.mock.calls.length).toBeGreaterThan(callCountBeforeChange);
    expect(element.querySelector('.hrms-month-caption')?.textContent?.trim()).toContain(
      formatMonth(previousMonth),
    );
  });
});

function createApi() {
  const month = monthKey(new Date());
  const dates = workingDaysInMonth(month);
  const previousMonthDate = previousMonthKey(month) + '-28';
  const worker: Worker = {
    id: 21,
    name: 'Amina Ben Ali',
    role: 'Technicienne',
    phone: '',
    weeklySalary: 700,
    createdWeek: getWeekStart(dates[0]),
    active: true,
    attendance: {},
  };
  const archivedWorker: Worker = {
    ...worker,
    id: 22,
    name: 'Archive',
    active: false,
    attendance: {},
  };
  const attendanceByDate: Record<string, Worker['attendance'][string]> = {
    [dates[0]]: 'FULL_DAY',
    [dates[1]]: 'HALF_DAY',
    [dates[2]]: 'ABSENT',
    [previousMonthDate]: 'FULL_DAY',
  };
  const advances: Advance[] = [
    makeAdvance(worker, 1, dates[0], 100, 80),
    makeAdvance(worker, 2, previousMonthDate, 40, 10),
    makeAdvance(worker, 3, monthDateAfter(month), 900, 0),
  ];
  const payments: Payment[] = [
    makePayment(worker, 1, dates[1], 300, 50, 25),
    makePayment(worker, 2, previousMonthDate, 120, 0),
    makePayment(worker, 3, monthDateAfter(month), 950, 0),
  ];
  const movements: MoneyMovement[] = [
    makeMovement(1, 'INFLOW', 'Ventes', 1000, dates[0], 'Vente client'),
    makeMovement(
      2,
      'OUTFLOW',
      'Carburant',
      25,
      dates[dates.length - 1],
      'Plein véhicule',
      'Sami Dimassi',
      dates[0],
    ),
    makeMovement(7, 'OUTFLOW', 'Carburant', 75, previousMonthDate, 'Ancien plein', 'Zied', dates[0]),
    makeMovement(9, 'OUTFLOW', 'Carburant', 25, dates[0], 'Plein Zied', 'Zied Dimassi'),
    makeMovement(3, 'OUTFLOW', 'WORKER_ADVANCE', 100, dates[0], 'Worker advance'),
    makeMovement(4, 'OUTFLOW', 'WORKER_PAYROLL', 300, dates[1], 'Weekly payroll'),
    makeMovement(5, 'INFLOW', 'Ventes', 500, previousMonthDate, 'Ancienne vente'),
    makeMovement(6, 'INFLOW', 'Ventes', 800, monthDateAfter(month), 'Vente future'),
    makeMovement(8, 'OUTFLOW', 'Carburant', 30, previousMonthDate, 'Achat en attente', 'Sami'),
    makeMovement(10, 'INFLOW', 'PLATEAU_CARRIER_ADVANCE', 40, dates[0], 'Avance Plateau', 'Sami'),
    { ...makeMovement(11, 'INFLOW', 'PLATEAU_CARRIER_PAYMENT', 60, dates[0], 'Paiement Plateau', 'Zied'), moneyPool: 'BANK' },
  ];
  return {
    getWorkers: vi.fn(async (weekStart: string) => {
      const attendance = Object.fromEntries(
        Object.entries(attendanceByDate).filter(([date]) => getWeekStart(date) === weekStart),
      );
      return [{ ...worker, attendance }, archivedWorker];
    }),
    getAdvances: vi.fn(async () => advances),
    getPayments: vi.fn(async () => payments),
    getMoneyMovements: vi.fn(async () => movements),
    getPoolSummary: vi.fn(async () => ({
      bureauTotal: 0,
      bankTotal: 0,
      companyTotal: 0,
    })),
    getTrackableMoneyMovements: vi.fn(async () =>
      movements.filter(
        (movement) =>
          movement.direction === 'OUTFLOW' &&
          movement.category !== 'WORKER_ADVANCE' &&
          movement.category !== 'WORKER_PAYROLL' &&
          movement.category !== 'BUREAU_WITHDRAWAL' &&
          movement.category !== 'BANK_WITHDRAWAL' &&
          movement.category !== 'USER_REIMBURSEMENT',
      ),
    ),
    getAuditHistory: vi.fn(async () => []),
    addPoolEntry: vi.fn(async (pool: 'BUREAU' | 'BANK', request: {
      amount: number; occurredOn: string; description: string | null;
    }) => {
      const created = makeMovement(
        movements.length + 20,
        'INFLOW',
        pool === 'BUREAU' ? 'BUREAU_MONEY_IN' : 'BANK_CHEQUE',
        request.amount,
        request.occurredOn,
        request.description ?? '',
      );
      created.moneyPool = pool;
      movements.push(created);
      return created;
    }),
    withdrawPool: vi.fn(async (pool: 'BUREAU' | 'BANK', request: {
      amount: number; occurredOn: string; description: string | null;
    }) => {
      const created = makeMovement(
        movements.length + 20,
        'OUTFLOW',
        pool === 'BUREAU' ? 'BUREAU_WITHDRAWAL' : 'BANK_WITHDRAWAL',
        request.amount,
        request.occurredOn,
        request.description ?? '',
      );
      created.moneyPool = pool;
      movements.push(created);
      return created;
    }),
    createMoneyMovement: vi.fn(async (request: MoneyMovementRequest) => {
      const created = makeMovement(
        movements.length + 1,
        request.direction,
        request.category,
        request.amount,
        request.occurredOn,
        request.description ?? '',
      );
      movements.push(created);
      return created;
    }),
  };
}

function createIsuzuApi() {
  const vehicles: IsuzuVehicle[] = [
    {
      id: 1,
      reference: 'ISZ-001',
      documentCode: 'ISZ-000001',
      documentNumber: '20261201',
      unit: 'pec',
      description: 'Plateforme',
      tonnage: 12,
      vehicleType: 'Camion',
      amountDue: 750,
      status: 'IN_YARD',
      createdOn: '2026-12-01',
      deliveryDriver: null,
      deliveredOn: null,
      checkId: null,
      checkNumber: null,
      paidOn: null,
    },
    {
      id: 2,
      reference: 'ISZ-002',
      documentCode: 'ISZ-000002',
      documentNumber: '20261202',
      unit: 'pec',
      description: 'Plateforme',
      tonnage: 8,
      vehicleType: 'Remorque',
      amountDue: 425.5,
      status: 'DELIVERED',
      createdOn: '2026-12-02',
      deliveryDriver: 'Karim',
      deliveredOn: '2026-12-03',
      checkId: null,
      checkNumber: null,
      paidOn: null,
    },
    {
      id: 3,
      reference: 'ISZ-003',
      documentCode: 'ISZ-000003',
      documentNumber: '20261203',
      unit: 'pec',
      description: 'Plateforme',
      tonnage: 6,
      vehicleType: 'Camion',
      amountDue: 500,
      status: 'PAID',
      createdOn: '2026-12-04',
      deliveryDriver: 'Sami',
      deliveredOn: '2026-12-05',
      checkId: 7,
      checkNumber: 'CH-001',
      paidOn: '2026-12-06',
    },
  ];
  const dashboard: IsuzuDashboard = {
    analytics: {
      inYardCount: 1,
      deliveredUnpaidCount: 1,
      deliveredUnpaidAmount: 425.5,
      checksReceivedInPeriod: 1,
      amountCollectedInPeriod: 500,
      outstandingAmount: 1175.5,
    },
    vehicles,
    checks: [
      {
        id: 7,
        checkNumber: 'CH-001',
        bankName: 'Banque STE',
        receivedOn: '2026-12-06',
        amount: 500,
        recordedBy: 'Sami',
        vehicles: [{ id: 3, reference: 'ISZ-003', documentNumber: '20261203', amount: 500 }],
      },
    ],
  };
  const invoice: IsuzuInvoice = {
    companyName: 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
    billNumber: 'ISUZU-ISZ-003',
    documentCode: 'ISZ-000003',
    documentNumber: '20261203',
    unit: 'pec',
    vehicleReference: 'ISZ-003',
    description: 'Plateforme',
    tonnage: 6,
    vehicleType: 'Camion',
    amount: 500,
    paidOn: '2026-12-06',
    checkNumber: 'CH-001',
    bankName: 'Banque STE',
    deliveryDriver: 'Sami',
    deliveredOn: '2026-12-05',
  };
  return {
    getDashboard: vi.fn(async () => dashboard),
    createVehicle: vi.fn(async () => vehicles[0]),
    recordDelivery: vi.fn(async () => vehicles[1]),
    receiveCheck: vi.fn(async () => dashboard.checks[0]),
    getInvoice: vi.fn(async () => invoice),
  };
}

function makeMovement(
  id: number,
  direction: MoneyMovement['direction'],
  category: string,
  amount: number,
  occurredOn: string,
  description: string,
  createdBy = 'Admin',
  reimbursedOn: string | null = null,
): MoneyMovement {
  return {
    id,
    direction,
    moneyPool: 'BUREAU',
    category,
    workerId: null,
    workerName: null,
    amount,
    occurredOn,
    description,
    createdBy,
    advanceId: null,
    reimbursedOn,
    reimbursedBy: reimbursedOn ? 'Zied' : null,
  };
}

function makeAdvance(
  worker: Worker,
  id: number,
  date: string,
  amount: number,
  remainingBalance: number,
): Advance {
  return {
    id,
    workerId: worker.id,
    workerName: worker.name,
    amount,
    remainingBalance,
    date,
    note: null,
    recordedBy: 'Admin',
    recordedByEmail: 'admin@example.com',
  };
}

function makePayment(
  worker: Worker,
  id: number,
  paidOn: string,
  cashPaid: number,
  advanceDeduction: number,
  carryOver = 0,
): Payment {
  return {
    id,
    workerId: worker.id,
    workerName: worker.name,
    weekStart: getWeekStart(paidOn),
    paidOn,
    weeklySalary: worker.weeklySalary,
    daysWorked: 6,
    earnedPay: cashPaid + advanceDeduction,
    advanceDeduction,
    cashPaid,
    carryOver,
    attendance: {},
    advanceDetails: [],
    paidBy: 'Admin',
    paidByEmail: 'admin@example.com',
  };
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function previousMonthKey(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return monthKey(new Date(year, monthNumber - 2, 1, 12));
}

function workingDaysInMonth(month: string): string[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const days: string[] = [];
  for (let day = 1; day <= new Date(year, monthNumber, 0).getDate(); day += 1) {
    const date = new Date(year, monthNumber - 1, day, 12);
    if (date.getDay() !== 0) days.push(toIsoDate(date));
  }
  return days;
}

function getMonthWeekStarts(month: string): string[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const firstDay = new Date(year, monthNumber - 1, 1, 12);
  const lastDay = new Date(year, monthNumber, 0, 12);
  firstDay.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));
  const weekStarts: string[] = [];
  while (firstDay <= lastDay) {
    weekStarts.push(toIsoDate(firstDay));
    firstDay.setDate(firstDay.getDate() + 7);
  }
  return weekStarts;
}

function getWeekStart(date: string): string {
  const day = new Date(`${date}T12:00:00`);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return toIsoDate(day);
}

function monthDateAfter(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return toIsoDate(new Date(year, monthNumber, 1, 12));
}

function monthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return toIsoDate(new Date(year, monthNumber, 0, 12));
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(amount);
}

function formatMonth(month: string): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(`${month}-01T12:00:00`),
  );
}
