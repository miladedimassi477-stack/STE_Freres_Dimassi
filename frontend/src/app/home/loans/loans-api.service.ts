import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export interface LoanPayment {
  id: number;
  amount: number;
  paidOn: string;
  note: string | null;
  recordedBy: string;
}

export interface Loan {
  id: number;
  lenderName: string;
  principalAmount: number;
  totalPaid: number;
  outstandingAmount: number;
  borrowedOn: string;
  note: string | null;
  recordedBy: string;
  paidOff: boolean;
  payments: LoanPayment[];
}

export interface LoanSummary {
  totalBorrowed: number;
  totalPaid: number;
  outstandingAmount: number;
  loanCount: number;
  activeLoanCount: number;
}

export interface CreateLoanRequest {
  lenderName: string;
  principalAmount: number;
  borrowedOn: string;
  note: string | null;
}

export type UpdateLoanRequest = CreateLoanRequest;

export interface LoanPaymentRequest {
  amount: number;
  paidOn: string;
  note: string | null;
}

@Injectable({ providedIn: 'root' })
export class LoansApi {
  private readonly http = inject(HttpClient);

  getLoans(): Promise<Loan[]> {
    return firstValueFrom(this.http.get<Loan[]>(`${API_BASE_URL}/loans`));
  }

  getSummary(): Promise<LoanSummary> {
    return firstValueFrom(this.http.get<LoanSummary>(`${API_BASE_URL}/loans/summary`));
  }

  createLoan(request: CreateLoanRequest): Promise<Loan> {
    return firstValueFrom(this.http.post<Loan>(`${API_BASE_URL}/loans`, request));
  }

  updateLoan(loanId: number, request: UpdateLoanRequest): Promise<Loan> {
    return firstValueFrom(this.http.put<Loan>(`${API_BASE_URL}/loans/${loanId}`, request));
  }

  deleteLoan(loanId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_BASE_URL}/loans/${loanId}`));
  }

  recordPayment(loanId: number, request: LoanPaymentRequest): Promise<Loan> {
    return firstValueFrom(
      this.http.post<Loan>(`${API_BASE_URL}/loans/${loanId}/payments`, request),
    );
  }
}
