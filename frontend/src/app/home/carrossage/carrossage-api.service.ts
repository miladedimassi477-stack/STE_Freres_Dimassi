import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';
import type { CarrossageDraft } from './carrossage-calculations';
import type { CarrossagePrintValues } from './carrossage-print-values';

export interface CarrossageListItem {
  id: number;
  documentNumber: string;
  status: 'DRAFT' | 'FINAL';
  builderName: string;
  ownerName: string;
  vin: string;
  registration: string;
  documentDate: string | null;
  updatedAt: string;
  printedAt: string | null;
}

export interface CarrossageRecord extends CarrossageListItem {
  fields: CarrossageDraft;
  createdAt: string;
}

export interface CarrossageBuilderSettings {
  builderName: string;
  builderAddress: string;
  builderPhone: string;
}

@Injectable({ providedIn: 'root' })
export class CarrossageApi {
  private readonly http = inject(HttpClient);

  getSettings(): Promise<CarrossageBuilderSettings> {
    return firstValueFrom(
      this.http.get<CarrossageBuilderSettings>(`${API_BASE_URL}/carrossage/settings`),
    );
  }

  updateSettings(settings: CarrossageBuilderSettings): Promise<CarrossageBuilderSettings> {
    return firstValueFrom(
      this.http.put<CarrossageBuilderSettings>(`${API_BASE_URL}/carrossage/settings`, settings),
    );
  }

  list(search: string): Promise<CarrossageListItem[]> {
    const params = new HttpParams().set('search', search);
    return firstValueFrom(
      this.http.get<CarrossageListItem[]>(`${API_BASE_URL}/carrossage`, { params }),
    );
  }

  get(id: number): Promise<CarrossageRecord> {
    return firstValueFrom(this.http.get<CarrossageRecord>(`${API_BASE_URL}/carrossage/${id}`));
  }

  create(fields: CarrossageDraft): Promise<CarrossageRecord> {
    return firstValueFrom(
      this.http.post<CarrossageRecord>(`${API_BASE_URL}/carrossage`, { fields }),
    );
  }

  update(id: number, fields: CarrossageDraft): Promise<CarrossageRecord> {
    return firstValueFrom(
      this.http.put<CarrossageRecord>(`${API_BASE_URL}/carrossage/${id}`, { fields }),
    );
  }

  duplicate(id: number): Promise<CarrossageRecord> {
    return firstValueFrom(
      this.http.post<CarrossageRecord>(`${API_BASE_URL}/carrossage/${id}/duplicate`, {}),
    );
  }

  markPrinted(id: number): Promise<CarrossageRecord> {
    return firstValueFrom(
      this.http.post<CarrossageRecord>(`${API_BASE_URL}/carrossage/${id}/printed`, {}),
    );
  }

  generatePdf(id: number, values: CarrossagePrintValues): Promise<Blob> {
    return firstValueFrom(
      this.http.post(`${API_BASE_URL}/carrossage/${id}/pdf`, { values }, { responseType: 'blob' }),
    );
  }

  generateCalibrationPdf(id: number): Promise<Blob> {
    return firstValueFrom(
      this.http.post(
        `${API_BASE_URL}/carrossage/${id}/pdf/calibration`,
        {},
        { responseType: 'blob' },
      ),
    );
  }

  delete(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_BASE_URL}/carrossage/${id}`));
  }
}
