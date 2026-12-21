import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export type PlateauCarrierStatus = 'IN_PROGRESS' | 'DELIVERED' | 'PAID';
export type PlateauPaymentPool = 'BUREAU' | 'BANK';
export type PlateauPaymentMethod = PlateauPaymentPool | 'CASH' | 'BANK_TRANSFER' | 'CHECK' | 'OTHER';

export interface PlateauCarrier {
  id: number;
  reference: string;
  clientName: string;
  clientPhone: string | null;
  destination: string | null;
  lengthMeters: number | null;
  widthMeters: number;
  heightMeters: number;
  amountDue: number;
  advanceAmount: number;
  balanceDue: number;
  desiredDeliveryOn: string | null;
  description: string;
  status: PlateauCarrierStatus;
  createdOn: string;
  deliveredOn: string | null;
  paidOn: string | null;
  paymentMethod: PlateauPaymentMethod | null;
  paymentReference: string | null;
  invoiceNumber: string | null;
}

export interface PlateauDashboard {
  summary: {
    totalCount: number;
    inProgressCount: number;
    deliveredUnpaidCount: number;
    deliveredUnpaidAmount: number;
    paidCount: number;
  };
  carriers: PlateauCarrier[];
}

export interface CarrierDevis {
  companyName: string;
  documentTitle: string;
  invoiceNumber: string;
  reference: string;
  clientName: string;
  clientPhone: string | null;
  destination: string | null;
  lengthMeters: number | null;
  widthMeters: number;
  heightMeters: number;
  description: string;
  amount: number;
  advanceAmount: number;
  deliveredOn: string | null;
  paidOn: string;
  paymentMethod: PlateauPaymentMethod;
  paymentReference: string | null;
}

export interface GeneralDevisRequest {
  devisNumber: string | null;
  devisDate: string;
  sellerAddress: string;
  sellerTaxId: string | null;
  sellerRib: string | null;
  clientName: string;
  clientTaxId: string | null;
  clientAddress: string | null;
  itemReference: string | null;
  itemDescription: string;
  quantity: number;
  unitPrice: number;
  fodecRate: number;
  vatRate: number;
  amountInWords: string | null;
  notes: string | null;
}

export interface GeneralDevis extends Omit<GeneralDevisRequest, 'devisNumber'> {
  id: number;
  devisNumber: string;
  totalHt: number;
  totalFodec: number;
  totalHtva: number;
  totalVat: number;
  totalTtc: number;
}

@Injectable({ providedIn: 'root' })
export class PlateauSpecialApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/plateau-special`;

  getDashboard(): Promise<PlateauDashboard> {
    return firstValueFrom(this.http.get<PlateauDashboard>(`${this.baseUrl}/dashboard`));
  }

  createCarrier(data: {
    reference: string | null;
    clientName: string;
    clientPhone: string | null;
    destination: string | null;
    lengthMeters: number | null;
    widthMeters: number;
    heightMeters: number;
    amountDue: number;
    advanceAmount: number;
    desiredDeliveryOn: string | null;
    description: string;
  }): Promise<PlateauCarrier> {
    return firstValueFrom(this.http.post<PlateauCarrier>(`${this.baseUrl}/carriers`, data));
  }

  deleteCarrier(carrierId: number): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.baseUrl}/carriers/${carrierId}`),
    );
  }

  recordDelivery(carrierId: number, deliveredOn: string): Promise<PlateauCarrier> {
    return firstValueFrom(
      this.http.put<PlateauCarrier>(`${this.baseUrl}/carriers/${carrierId}/delivery`, {
        deliveredOn,
      }),
    );
  }

  recordPayment(
    carrierId: number,
    data: {
      amount: number;
      paidOn: string;
      pool: PlateauPaymentPool;
      reference: string | null;
    },
  ): Promise<PlateauCarrier> {
    return firstValueFrom(
      this.http.post<PlateauCarrier>(`${this.baseUrl}/carriers/${carrierId}/payment`, data),
    );
  }

  getCarrierDevis(carrierId: number): Promise<CarrierDevis> {
    return firstValueFrom(
      this.http.get<CarrierDevis>(`${this.baseUrl}/carriers/${carrierId}/devis`),
    );
  }

  createGeneralDevis(data: GeneralDevisRequest): Promise<GeneralDevis> {
    return firstValueFrom(this.http.post<GeneralDevis>(`${this.baseUrl}/general-devis`, data));
  }

  getGeneralDevis(): Promise<GeneralDevis[]> {
    return firstValueFrom(this.http.get<GeneralDevis[]>(`${this.baseUrl}/general-devis`));
  }
}
