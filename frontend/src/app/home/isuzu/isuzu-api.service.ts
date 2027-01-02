import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export type IsuzuVehicleStatus = 'IN_YARD' | 'DELIVERED' | 'PAID';

export interface IsuzuVehicle {
  id: number;
  reference: string;
  documentCode: string;
  documentNumber: string;
  unit: string;
  description: string | null;
  tonnage: number | null;
  vehicleType: string | null;
  amountDue: number;
  status: IsuzuVehicleStatus;
  createdOn: string;
  deliveryDriver: string | null;
  deliveredOn: string | null;
  checkId: number | null;
  checkNumber: string | null;
  paidOn: string | null;
}

export interface IsuzuCheckVehicle {
  id: number;
  reference: string;
  documentNumber: string;
  amount: number;
}

export interface IsuzuCheck {
  id: number;
  checkNumber: string;
  bankName: string;
  receivedOn: string;
  amount: number;
  recordedBy: string;
  vehicles: IsuzuCheckVehicle[];
}

export interface IsuzuInvoice {
  companyName: string;
  billNumber: string;
  vehicleReference: string;
  documentCode: string;
  documentNumber: string;
  unit: string;
  description: string | null;
  tonnage: number | null;
  vehicleType: string | null;
  amount: number;
  paidOn: string | null;
  checkNumber: string | null;
  bankName: string | null;
  deliveryDriver: string | null;
  deliveredOn: string | null;
}

export interface IsuzuAnalytics {
  inYardCount: number;
  deliveredUnpaidCount: number;
  deliveredUnpaidAmount?: number;
  checksReceivedInPeriod: number;
  amountCollectedInPeriod: number;
  outstandingAmount: number;
}

export interface IsuzuDashboard {
  analytics: IsuzuAnalytics;
  vehicles: IsuzuVehicle[];
  checks: IsuzuCheck[];
}

export interface IsuzuDocumentDetailsUpdate {
  vehicleId: number;
  documentNumber: string;
  unit: string;
}

@Injectable({ providedIn: 'root' })
export class IsuzuApi {
  private readonly http = inject(HttpClient);

  getDashboard(from: string, to: string): Promise<IsuzuDashboard> {
    const params = new HttpParams().set('from', from).set('to', to);
    return firstValueFrom(
      this.http.get<IsuzuDashboard>(`${API_BASE_URL}/isuzu/dashboard`, { params }),
    );
  }

  createVehicle(data: {
    reference: string;
    description: string | null;
    tonnage: number;
    vehicleType: string;
    amountDue: number;
    createdOn: string;
  }): Promise<IsuzuVehicle> {
    return firstValueFrom(
      this.http.post<IsuzuVehicle>(`${API_BASE_URL}/isuzu/vehicles`, data),
    );
  }

  deleteVehicle(vehicleId: number): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${API_BASE_URL}/isuzu/vehicles/${vehicleId}`),
    );
  }

  recordDelivery(
    vehicleId: number,
    data: { driverName: string; deliveredOn: string },
  ): Promise<IsuzuVehicle> {
    return firstValueFrom(
      this.http.put<IsuzuVehicle>(`${API_BASE_URL}/isuzu/vehicles/${vehicleId}/delivery`, data),
    );
  }

  updateDocumentDetails(vehicles: IsuzuDocumentDetailsUpdate[]): Promise<IsuzuVehicle[]> {
    return firstValueFrom(
      this.http.put<IsuzuVehicle[]>(`${API_BASE_URL}/isuzu/vehicles/document-details`, { vehicles }),
    );
  }

  receiveCheck(data: {
    checkNumber: string;
    bankName: string;
    receivedOn: string;
    amount: number;
    vehicleIds: number[];
  }): Promise<IsuzuCheck> {
    return firstValueFrom(
      this.http.post<IsuzuCheck>(`${API_BASE_URL}/isuzu/checks`, data),
    );
  }

  getInvoice(vehicleId: number): Promise<IsuzuInvoice> {
    return firstValueFrom(
      this.http.get<IsuzuInvoice>(`${API_BASE_URL}/isuzu/vehicles/${vehicleId}/invoice`),
    );
  }

}
