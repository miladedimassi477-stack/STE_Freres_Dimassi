import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export type PurchaseStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export interface PurchasePayment {
  id: number;
  amount: number;
  paidOn: string;
  note: string | null;
  recordedBy: string;
}

export interface PurchaseInvoice {
  id: number;
  supplierName: string | null;
  factureDate: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: PurchaseStatus;
  description: string | null;
  imageUrl: string;
  payments: PurchasePayment[];
  recordedBy: string;
}

export interface PurchasePaymentRequest {
  amount: number;
  paidOn: string;
  note: string | null;
}

@Injectable({ providedIn: 'root' })
export class PurchasesApi {
  private readonly http = inject(HttpClient);

  getFactures(): Promise<PurchaseInvoice[]> {
    return firstValueFrom(this.http.get<PurchaseInvoice[]>(`${API_BASE_URL}/purchases`));
  }

  createFacture(data: {
    supplierName: string;
    factureDate: string;
    totalAmount: number;
    description: string;
    image: File;
  }): Promise<PurchaseInvoice> {
    return firstValueFrom(
      this.http.post<PurchaseInvoice>(`${API_BASE_URL}/purchases`, this.toFormData(data)),
    );
  }

  updateFacture(
    id: number,
    data: {
      supplierName: string;
      factureDate: string;
      totalAmount: number;
      description: string;
      image: File | null;
    },
  ): Promise<PurchaseInvoice> {
    return firstValueFrom(
      this.http.put<PurchaseInvoice>(`${API_BASE_URL}/purchases/${id}`, this.toFormData(data)),
    );
  }

  deleteFacture(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_BASE_URL}/purchases/${id}`));
  }

  addPayment(id: number, data: PurchasePaymentRequest): Promise<PurchaseInvoice> {
    return firstValueFrom(
      this.http.post<PurchaseInvoice>(`${API_BASE_URL}/purchases/${id}/payments`, data),
    );
  }

  updatePayment(id: number, data: PurchasePaymentRequest): Promise<PurchaseInvoice> {
    return firstValueFrom(
      this.http.put<PurchaseInvoice>(`${API_BASE_URL}/purchases/payments/${id}`, data),
    );
  }

  deletePayment(id: number): Promise<PurchaseInvoice> {
    return firstValueFrom(
      this.http.delete<PurchaseInvoice>(`${API_BASE_URL}/purchases/payments/${id}`),
    );
  }

  private toFormData(data: {
    supplierName: string;
    factureDate: string;
    totalAmount: number;
    description: string;
    image: File | null;
  }): FormData {
    const form = new FormData();
    form.set('totalAmount', String(data.totalAmount));
    if (data.supplierName) form.set('supplierName', data.supplierName);
    if (data.factureDate) form.set('factureDate', data.factureDate);
    if (data.description) form.set('description', data.description);
    if (data.image) form.set('image', data.image);
    return form;
  }
}
