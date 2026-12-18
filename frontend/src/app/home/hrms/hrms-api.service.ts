import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export type AttendanceStatus = 'ABSENT' | 'HALF_DAY' | 'FULL_DAY';
export type CashDirection = 'INFLOW' | 'OUTFLOW';

export interface AuditRecord {
  id: number;
  entityType: 'ADVANCE' | 'MONEY_MOVEMENT' | 'PAYROLL';
  entityId: number;
  action: string;
  actor: string;
  actorEmail: string;
  occurredAt: string;
  beforeData: string | null;
  afterData: string | null;
}

export interface Worker {
  id: number;
  name: string;
  role: string;
  phone: string;
  weeklySalary: number;
  createdWeek: string;
  active: boolean;
  attendance: Record<string, AttendanceStatus>;
}

export interface Advance {
  id: number;
  workerId: number;
  workerName: string;
  amount: number;
  remainingBalance: number;
  date: string;
  note: string | null;
  recordedBy: string;
  recordedByEmail: string;
}

export interface AdvanceDeduction {
  advanceId: number;
  advanceDate: string;
  note: string | null;
  originalAmount: number;
  balanceBefore: number;
  deducted: number;
  balanceAfter: number;
  recordedBy: string;
}

export interface Payment {
  id: number;
  workerId: number;
  workerName: string;
  weekStart: string;
  paidOn: string;
  weeklySalary: number;
  daysWorked: number;
  earnedPay: number;
  advanceDeduction: number;
  cashPaid: number;
  carryOver: number;
  attendance: Record<string, AttendanceStatus>;
  advanceDetails: AdvanceDeduction[];
  paidBy: string;
  paidByEmail: string;
}

export interface MoneyMovement {
  id: number;
  direction: CashDirection;
  category: string;
  workerId: number | null;
  workerName: string | null;
  amount: number;
  occurredOn: string;
  description: string | null;
  createdBy: string;
  advanceId: number | null;
  reimbursedOn: string | null;
  reimbursedBy: string | null;
}

export interface MoneyMovementRequest {
  direction: CashDirection;
  category: string;
  amount: number;
  occurredOn: string;
  description: string | null;
}

export interface MoneyReimbursementEvent {
  id: number;
  memberName: string;
  amount: number;
  reimbursedOn: string;
  reimbursedBy: string;
}

export interface MoneyReimbursementResult extends MoneyReimbursementEvent {
  memberName: string;
  amount: number;
  remainingAmount: number;
}

export interface Payroll {
  workerId: number;
  workerName: string;
  role: string;
  weekStart: string;
  weeklySalary: number;
  daysWorked: number;
  earnedPay: number;
  advanceBalance: number;
  maximumDeduction: number;
  attendanceComplete: boolean;
  attendance: Record<string, AttendanceStatus>;
  advances: Advance[];
  payment: Payment | null;
}

@Injectable({ providedIn: 'root' })
export class HrmsApi {
  private readonly http = inject(HttpClient);

  getWorkers(weekStart: string): Promise<Worker[]> {
    const params = new HttpParams().set('weekStart', weekStart).set('includeInactive', true);
    return firstValueFrom(
      this.http.get<Worker[]>(`${API_BASE_URL}/hrms/workers`, { params }),
    );
  }

  getPayroll(weekStart: string): Promise<Payroll[]> {
    return firstValueFrom(
      this.http.get<Payroll[]>(`${API_BASE_URL}/hrms/payroll`, {
        params: new HttpParams().set('weekStart', weekStart),
      }),
    );
  }

  getAdvances(): Promise<Advance[]> {
    return firstValueFrom(this.http.get<Advance[]>(`${API_BASE_URL}/hrms/advances`));
  }

  getPayments(): Promise<Payment[]> {
    return firstValueFrom(this.http.get<Payment[]>(`${API_BASE_URL}/hrms/payroll/payments`));
  }

  getMoneyMovements(from: string, to: string): Promise<MoneyMovement[]> {
    const params = new HttpParams().set('from', from).set('to', to);
    return firstValueFrom(
      this.http.get<MoneyMovement[]>(`${API_BASE_URL}/hrms/money-movements`, { params }),
    );
  }

  getTrackableMoneyMovements(): Promise<MoneyMovement[]> {
    return firstValueFrom(
      this.http.get<MoneyMovement[]>(`${API_BASE_URL}/hrms/money-movements/tracking`),
    );
  }

  getMoneyReimbursements(from?: string, to?: string): Promise<MoneyReimbursementEvent[]> {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return firstValueFrom(
      this.http.get<MoneyReimbursementEvent[]>(
        `${API_BASE_URL}/hrms/money-movements/reimbursements`,
        { params },
      ),
    );
  }

  getAuditHistory(entityType: AuditRecord['entityType'], entityId: number): Promise<AuditRecord[]> {
    const params = new HttpParams().set('entityType', entityType).set('entityId', entityId);
    return firstValueFrom(
      this.http.get<AuditRecord[]>(`${API_BASE_URL}/hrms/audit`, { params }),
    );
  }

  createMoneyMovement(data: MoneyMovementRequest): Promise<MoneyMovement> {
    return firstValueFrom(
      this.http.post<MoneyMovement>(`${API_BASE_URL}/hrms/money-movements`, data),
    );
  }

  updateMoneyMovement(id: number, data: MoneyMovementRequest): Promise<MoneyMovement> {
    return firstValueFrom(
      this.http.put<MoneyMovement>(`${API_BASE_URL}/hrms/money-movements/${id}`, data),
    );
  }

  deleteMoneyMovement(id: number): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${API_BASE_URL}/hrms/money-movements/${id}`),
    );
  }

  reimburseMyOutstandingExpenses(amount: number): Promise<MoneyReimbursementResult> {
    return firstValueFrom(
      this.http.patch<MoneyReimbursementResult>(
        `${API_BASE_URL}/hrms/money-movements/reimburse-self`,
        { amount },
      ),
    );
  }

  createWorker(data: Omit<Worker, 'id' | 'createdWeek' | 'active' | 'attendance'>): Promise<Worker> {
    return firstValueFrom(this.http.post<Worker>(`${API_BASE_URL}/hrms/workers`, data));
  }

  updateWorker(
    workerId: number,
    data: Omit<Worker, 'id' | 'createdWeek' | 'active' | 'attendance'>,
  ): Promise<Worker> {
    return firstValueFrom(this.http.put<Worker>(`${API_BASE_URL}/hrms/workers/${workerId}`, data));
  }

  setWorkerActive(workerId: number, active: boolean): Promise<Worker> {
    return firstValueFrom(
      this.http.patch<Worker>(`${API_BASE_URL}/hrms/workers/${workerId}/active`, { active }),
    );
  }

  deleteWorker(workerId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_BASE_URL}/hrms/workers/${workerId}`));
  }

  setAttendance(workerId: number, date: string, status: AttendanceStatus | null): Promise<void> {
    const url = `${API_BASE_URL}/hrms/workers/${workerId}/attendance/${date}`;
    return status
      ? firstValueFrom(this.http.put<void>(url, { status }))
      : firstValueFrom(this.http.delete<void>(url));
  }

  createAdvance(
    workerId: number,
    data: { amount: number; date: string; note: string | null },
  ): Promise<Advance> {
    return firstValueFrom(
      this.http.post<Advance>(`${API_BASE_URL}/hrms/workers/${workerId}/advances`, data),
    );
  }

  updateAdvance(
    id: number,
    data: { amount: number; date: string; note: string | null },
  ): Promise<Advance> {
    return firstValueFrom(
      this.http.put<Advance>(`${API_BASE_URL}/hrms/advances/${id}`, data),
    );
  }

  settlePayroll(workerId: number, weekStart: string, advanceDeduction: number): Promise<Payment> {
    return firstValueFrom(
      this.http.post<Payment>(`${API_BASE_URL}/hrms/workers/${workerId}/payroll`, {
        weekStart,
        advanceDeduction,
      }),
    );
  }
}
