import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Advance, HrmsApi, Payroll, Payment, Worker } from './hrms-api.service';
import { Hrms } from './hrms';

describe('Hrms', () => {
  let fixture: ComponentFixture<Hrms>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Hrms],
      providers: [{ provide: HrmsApi, useValue: api }],
    }).compileComponents();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function clickTab(index: number): Promise<void> {
    (element().querySelectorAll('.hrms-tab')[index] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function mount(): Promise<void> {
    fixture = TestBed.createComponent(Hrms);
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  it('loads persistent workers and orders attendance, payments, then workers', async () => {
    api.workersStore.push(makeWorker());
    api.payrollStore.push(makePayroll(api.workersStore[0]));
    await mount();

    expect(element().querySelectorAll('.hrms-tab')[0].textContent).toContain('Présences');
    expect(element().querySelectorAll('.hrms-tab')[1].textContent).toContain('Paiements');
    expect(element().querySelectorAll('.hrms-tab')[2].textContent).toContain('Travailleurs');
    expect(element().textContent).toContain('Amina Ben Ali');
    expect(element().textContent).not.toContain('Aperçu non connecté');
  });

  it('shows the sum of accrued wages before advance deductions', async () => {
    const firstWorker = makeWorker(1, 'Amina Ben Ali');
    const secondWorker = makeWorker(2, 'Nour Ben Ali');
    api.workersStore.push(firstWorker, secondWorker);
    api.payrollStore.push(makePayroll(firstWorker), makePayroll(secondWorker));
    api.payrollStore[0].earnedPay = 500;
    api.payrollStore[1].earnedPay = 300;
    await mount();
    await clickTab(1);

    const summaryCard = element().querySelector('.payroll-summary-card') as HTMLElement;
    expect(summaryCard.textContent).toContain('Salaires acquis cette semaine');
    expect(summaryCard.textContent).toContain('800,00');
  });

  it('saves attendance changes through the backend API', async () => {
    const worker = makeWorker();
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    await mount();

    const attendance = element().querySelector('.attendance-day select') as HTMLSelectElement;
    attendance.value = 'FULL_DAY';
    attendance.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();

    expect(api.setAttendance).toHaveBeenCalledWith(worker.id, Object.keys(worker.attendance)[0], 'FULL_DAY');
  });

  it('colors the attendance selector for full days, half days, and absences', async () => {
    const worker = makeWorker();
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    await mount();

    for (const [status, statusClass] of [
      ['FULL_DAY', 'attendance-status-full'],
      ['HALF_DAY', 'attendance-status-half'],
      ['ABSENT', 'attendance-status-absent'],
    ] as const) {
      const attendance = element().querySelector('.attendance-day select') as HTMLSelectElement;
      attendance.value = status;
      attendance.dispatchEvent(new Event('change', { bubbles: true }));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(element().querySelector('.attendance-day select')?.classList.contains(statusClass)).toBe(true);
    }
  });

  it('opens the advance form for a worker from attendance logging', async () => {
    const worker = makeWorker();
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    await mount();

    expect(element().textContent).toContain(worker.name);
    (element().querySelector('.attendance-advance-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const workerSelect = element().querySelector(
      '.hrms-dialog select[name="workerId"]',
    ) as HTMLSelectElement;
    expect(workerSelect.value).toBe(String(worker.id));
    const daySelect = element().querySelector(
      '.hrms-dialog select[name="dayIndex"]',
    ) as HTMLSelectElement;
    expect(daySelect.value).toBe(String(currentWorkDayIndex()));
  });

  it('submits an advance for the worker selected in the form', async () => {
    const firstWorker = makeWorker(1, 'Amina Ben Ali');
    const selectedWorker = makeWorker(2, 'Nour Ben Ali');
    api.workersStore.push(firstWorker, selectedWorker);
    api.payrollStore.push(makePayroll(firstWorker), makePayroll(selectedWorker));
    await mount();
    await clickTab(1);

    const addAdvanceButton = Array.from(
      element().querySelectorAll('.hrms-heading-actions button'),
    ).find((button) => button.textContent?.includes('Enregistrer une avance')) as HTMLButtonElement;
    addAdvanceButton.click();
    fixture.detectChanges();

    const form = element().querySelector('.hrms-dialog form') as HTMLFormElement;
    const workerSelect = form.querySelector('select[name="workerId"]') as HTMLSelectElement;
    workerSelect.value = String(selectedWorker.id);
    workerSelect.dispatchEvent(new Event('change', { bubbles: true }));
    const amountInput = form.querySelector('input[name="amount"]') as HTMLInputElement;
    amountInput.value = '125';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.createAdvance).toHaveBeenCalledWith(selectedWorker.id, {
      amount: 125,
      date: shiftedDate(selectedWorker.createdWeek, currentWorkDayIndex()),
      note: null,
    });

    expect(api.createAdvance).not.toHaveBeenCalledWith(firstWorker.id, expect.anything());
  });

  it('shows the worker advance total beneath the respective attendance day', async () => {
    const worker = makeWorker();
    const dayIndex = currentWorkDayIndex();
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    api.advancesStore.push(
      makeAdvance(worker, 17, shiftedDate(worker.createdWeek, dayIndex), 'Current day'),
    );
    await mount();

    const day = element().querySelectorAll('.attendance-day')[dayIndex] as HTMLElement;
    expect(day.querySelector('.attendance-day-advance')?.textContent).toContain('25,00');
    expect(day.querySelector('.attendance-day-advance')?.classList).toContain(
      'attendance-day-advance-active',
    );
  });

  it('keeps the original worker selected when editing an advance', async () => {
    const worker = makeWorker(2, 'Nour Ben Ali');
    const advance = makeAdvance(worker, 17, worker.createdWeek, 'Emergency');
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    api.advancesStore.push(advance);
    await mount();
    await clickTab(1);

    const editButton = Array.from(element().querySelectorAll('.advance-row button'))
      .find((button) => button.textContent?.trim() === 'Modifier') as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();

    const form = element().querySelector('.hrms-dialog form') as HTMLFormElement;
    expect(form.querySelector('select[name="workerId"]')?.hasAttribute('disabled')).toBe(true);
    (form.querySelector('input[name="amount"]') as HTMLInputElement).value = '35';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.updateAdvance).toHaveBeenCalledWith(advance.id, {
      amount: 35,
      date: advance.date,
      note: advance.note,
    });
  });

  it('deletes an unused advance from the advance history', async () => {
    const worker = makeWorker(2, 'Nour Ben Ali');
    const advance = makeAdvance(worker, 17, worker.createdWeek, 'Emergency');
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    api.advancesStore.push(advance);
    await mount();
    await clickTab(1);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const deleteButton = Array.from(element().querySelectorAll('.advance-row button'))
      .find((button) => button.textContent?.trim() === 'Supprimer') as HTMLButtonElement;
    deleteButton.click();
    await fixture.whenStable();

    expect(api.deleteAdvance).toHaveBeenCalledWith(advance.id);
    expect(api.advancesStore).not.toContain(advance);
  });

  it('shows advance and payment histories only for the selected week', async () => {
    const worker = makeWorker();
    const previousWeek = shiftedDate(worker.createdWeek, -7);
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    api.advancesStore.push(
      makeAdvance(worker, 1, worker.createdWeek, 'Current week'),
      makeAdvance(worker, 2, previousWeek, 'Previous week'),
    );
    api.paymentsStore.push(
      makePayment(worker, 1, worker.createdWeek),
      makePayment(worker, 2, previousWeek),
    );
    await mount();
    await clickTab(1);

    expect(
      element().querySelector('[aria-labelledby="advance-history-title"]')?.textContent,
    ).toContain('Current week');
    expect(
      element().querySelector('[aria-labelledby="advance-history-title"]')?.textContent,
    ).not.toContain('Previous week');
    expect(
      element().querySelectorAll('[aria-labelledby="advance-history-title"] .advance-row'),
    ).toHaveLength(1);
    expect(
      element().querySelectorAll('[aria-labelledby="settlement-history-title"] .advance-row'),
    ).toHaveLength(1);

    const weekInput = element().querySelector('.week-picker input') as HTMLInputElement;
    weekInput.value = previousWeek;
    weekInput.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(
      element().querySelector('[aria-labelledby="advance-history-title"]')?.textContent,
    ).toContain('Previous week');
    expect(
      element().querySelector('[aria-labelledby="advance-history-title"]')?.textContent,
    ).not.toContain('Current week');
    expect(
      element().querySelectorAll('[aria-labelledby="advance-history-title"] .advance-row'),
    ).toHaveLength(1);
    expect(
      element().querySelectorAll('[aria-labelledby="settlement-history-title"] .advance-row'),
    ).toHaveLength(1);
  });

  it('submits the administrator-selected advance deduction with payroll', async () => {
    const worker = makeWorker();
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    await mount();

    await clickTab(1);
    (
      element().querySelector(
        '.payroll-card-footer button.hrms-button:not(.payroll-print-button)',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const deduction = element().querySelector('.deduction-input input') as HTMLInputElement;
    deduction.value = '65';
    deduction.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (element().querySelector('.hrms-dialog .hrms-button-primary') as HTMLButtonElement).click();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.settlePayroll).toHaveBeenCalledWith(worker.id, worker.createdWeek, 65);
    expect(element().querySelector('.payroll-card-settled')).toBeTruthy();
    await clickTab(0);
    expect(element().querySelector('.attendance-card-settled')).toBeTruthy();
  });

  it('prints a single worker payroll slip with attendance, pay totals, and signatures', async () => {
    const worker = makeWorker();
    const mondayAdvance = makeAdvance(worker, 31, worker.createdWeek, 'Transport');
    const secondMondayAdvance = makeAdvance(worker, 32, worker.createdWeek, 'Repas');
    const wednesdayAdvance = makeAdvance(worker, 33, shiftedDate(worker.createdWeek, 2), 'Urgence');
    secondMondayAdvance.amount = 40;
    wednesdayAdvance.amount = 15;
    api.workersStore.push(worker);
    api.payrollStore.push(makePayroll(worker));
    api.advancesStore.push(mondayAdvance, secondMondayAdvance, wednesdayAdvance);
    await mount();
    await clickTab(1);

    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => undefined);
    (element().querySelector('.payroll-print-button') as HTMLButtonElement).click();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const slips = element().querySelectorAll('.payroll-print-slip');
    expect(
      element().querySelector('.hrms-page')?.lastElementChild?.classList.contains('payroll-print-slips'),
    ).toBe(true);
    expect(slips).toHaveLength(1);
    expect(slips[0].textContent).toContain(worker.name);
    expect(slips[0].textContent).toContain('Journée complète');
    const attendanceRows = Array.from(
      slips[0].querySelectorAll('.payroll-slip-attendance tbody tr'),
    ) as HTMLTableRowElement[];
    expect(attendanceRows[0].cells[3].textContent).toContain('25,00 TND');
    expect(attendanceRows[0].cells[3].textContent).toContain('Transport');
    expect(attendanceRows[0].cells[3].textContent).toContain('40,00 TND');
    expect(attendanceRows[0].cells[3].textContent).toContain('Repas');
    expect(attendanceRows[1].cells[3].textContent).toContain('—');
    expect(attendanceRows[2].cells[3].textContent).toContain('15,00 TND');
    expect(attendanceRows[2].cells[3].textContent).toContain('Urgence');
    expect(slips[0].textContent).toContain('Salaire brut acquis');
    expect(slips[0].textContent).toContain('Total payé cette semaine');
    expect(slips[0].textContent).toContain('Signature de l’employeur');
    expect(slips[0].textContent).toContain('Signature du travailleur');
    expect(print).toHaveBeenCalledOnce();

    window.dispatchEvent(new Event('afterprint'));
    print.mockRestore();
    focus.mockRestore();
  });

  it('prints all workers directly from the isolated print container', async () => {
    const firstWorker = makeWorker(1, 'Amina Ben Ali');
    const secondWorker = makeWorker(2, 'Nour Ben Ali');
    api.workersStore.push(firstWorker, secondWorker);
    api.payrollStore.push(makePayroll(firstWorker), makePayroll(secondWorker));
    await mount();
    await clickTab(1);

    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => undefined);
    (element().querySelector('.hrms-heading-actions button:nth-of-type(2)') as HTMLButtonElement).click();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const slips = element().querySelectorAll('.payroll-print-slip');
    expect(slips).toHaveLength(2);
    expect(slips[0].textContent).toContain(firstWorker.name);
    expect(slips[1].textContent).toContain(secondWorker.name);
    expect(slips[0].classList.contains('payroll-print-slip-last')).toBe(false);
    expect(slips[1].classList.contains('payroll-print-slip-last')).toBe(true);
    expect(print).toHaveBeenCalledOnce();

    window.dispatchEvent(new Event('afterprint'));
    print.mockRestore();
    focus.mockRestore();
  });
});

function createApi() {
  const workersStore: Worker[] = [];
  const payrollStore: Payroll[] = [];
  const advancesStore: Advance[] = [];
  const paymentsStore: Payment[] = [];
  const api = {
    workersStore,
    payrollStore,
    advancesStore,
    paymentsStore,
    getWorkers: vi.fn(async () => workersStore),
    getPayroll: vi.fn(async () => payrollStore),
    getAdvances: vi.fn(async () => advancesStore),
    getPayments: vi.fn(async () => paymentsStore),
    getAuditHistory: vi.fn(async () => []),
    updateAdvance: vi.fn(async (
      id: number,
      data: { amount: number; date: string; note: string | null },
    ) => {
      const advance = advancesStore.find((entry) => entry.id === id);
      if (!advance) throw new Error('Advance not found');
      advance.amount = data.amount;
      advance.remainingBalance = data.amount;
      advance.date = data.date;
      advance.note = data.note;
      return advance;
    }),
    deleteAdvance: vi.fn(async (id: number) => {
      const index = advancesStore.findIndex((entry) => entry.id === id);
      if (index >= 0) advancesStore.splice(index, 1);
    }),
    createWorker: vi.fn(async (data: Omit<Worker, 'id' | 'createdWeek' | 'active' | 'attendance'>) => {
      const worker: Worker = {
        ...data,
        id: 1,
        createdWeek: mondayOfToday(),
        active: true,
        attendance: {},
      };
      workersStore.push(worker);
      payrollStore.push(makePayroll(worker));
      return worker;
    }),
    updateWorker: vi.fn(async (id: number, data: Omit<Worker, 'id' | 'createdWeek' | 'active' | 'attendance'>) => {
      const worker = workersStore.find((entry) => entry.id === id);
      if (!worker) throw new Error('Worker not found');
      Object.assign(worker, data);
      return worker;
    }),
    setWorkerActive: vi.fn(async (id: number, active: boolean) => {
      const worker = workersStore.find((entry) => entry.id === id);
      if (!worker) throw new Error('Worker not found');
      worker.active = active;
      return worker;
    }),
    deleteWorker: vi.fn(async (id: number) => {
      const index = workersStore.findIndex((entry) => entry.id === id);
      if (index >= 0) workersStore.splice(index, 1);
    }),
    setAttendance: vi.fn(async (id: number, date: string, status: Worker['attendance'][string] | null) => {
      const worker = workersStore.find((entry) => entry.id === id);
      if (!worker) throw new Error('Worker not found');
      if (status) worker.attendance[date] = status;
      else delete worker.attendance[date];
    }),
    createAdvance: vi.fn(async (
      workerId: number,
      data: { amount: number; date: string; note: string | null },
    ) => {
      const worker = workersStore.find((entry) => entry.id === workerId);
      if (!worker) throw new Error('Worker not found');
      const advance = makeAdvance(worker, advancesStore.length + 1, data.date, data.note ?? '');
      advance.amount = data.amount;
      advancesStore.push(advance);
      return advance;
    }),
    settlePayroll: vi.fn(async (id: number, weekStart: string, advanceDeduction: number) => {
      const worker = workersStore.find((entry) => entry.id === id);
      const existing = payrollStore.find((entry) => entry.workerId === id);
      if (!worker || !existing) throw new Error('Payroll not found');
      const payment: Payment = {
        id: 1,
        workerId: id,
        workerName: worker.name,
        weekStart,
        paidOn: mondayOfToday(),
        weeklySalary: worker.weeklySalary,
        daysWorked: 6,
        earnedPay: 600,
        advanceDeduction,
        cashPaid: 600 - advanceDeduction,
        carryOver: 100 - advanceDeduction,
        attendance: worker.attendance,
        advanceDetails: [],
        paidBy: 'Admin',
        paidByEmail: 'admin@example.com',
      };
      const updated = { ...existing, payment };
      payrollStore.splice(payrollStore.indexOf(existing), 1, updated);
      paymentsStore.push(payment);
      return payment;
    }),
  };
  return api;
}

function makeWorker(id = 1, name = 'Amina Ben Ali'): Worker {
  const createdWeek = mondayOfToday();
  return {
    id,
    name,
    role: 'Soudeuse',
    phone: '',
    weeklySalary: 600,
    createdWeek,
    active: true,
    attendance: {
      [`${createdWeek}`]: 'FULL_DAY',
      [`${shiftedDate(createdWeek, 1)}`]: 'FULL_DAY',
      [`${shiftedDate(createdWeek, 2)}`]: 'FULL_DAY',
      [`${shiftedDate(createdWeek, 3)}`]: 'FULL_DAY',
      [`${shiftedDate(createdWeek, 4)}`]: 'FULL_DAY',
      [`${shiftedDate(createdWeek, 5)}`]: 'FULL_DAY',
    },
  };
}

function makePayroll(worker: Worker): Payroll {
  return {
    workerId: worker.id,
    workerName: worker.name,
    role: worker.role,
    weekStart: worker.createdWeek,
    weeklySalary: worker.weeklySalary,
    daysWorked: 6,
    earnedPay: worker.weeklySalary,
    advanceBalance: 100,
    maximumDeduction: 100,
    attendanceComplete: true,
    attendance: worker.attendance,
    advances: [],
    payment: null,
  };
}

function makeAdvance(worker: Worker, id: number, date: string, note: string): Advance {
  return {
    id,
    workerId: worker.id,
    workerName: worker.name,
    amount: 25,
    remainingBalance: 25,
    date,
    note,
    recordedBy: 'Admin',
    recordedByEmail: 'admin@example.com',
  };
}

function makePayment(worker: Worker, id: number, weekStart: string): Payment {
  return {
    id,
    workerId: worker.id,
    workerName: worker.name,
    weekStart,
    paidOn: weekStart,
    weeklySalary: worker.weeklySalary,
    daysWorked: 6,
    earnedPay: worker.weeklySalary,
    advanceDeduction: 0,
    cashPaid: worker.weeklySalary,
    carryOver: 0,
    attendance: worker.attendance,
    advanceDetails: [],
    paidBy: 'Admin',
    paidByEmail: 'admin@example.com',
  };
}

function mondayOfToday(): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function currentWorkDayIndex(): number {
  const dayIndex = (new Date().getDay() + 6) % 7;
  return dayIndex < 6 ? dayIndex : 0;
}

function shiftedDate(date: string, days: number): string {
  const shifted = new Date(`${date}T12:00:00`);
  shifted.setDate(shifted.getDate() + days);
  return shifted.toISOString().slice(0, 10);
}
