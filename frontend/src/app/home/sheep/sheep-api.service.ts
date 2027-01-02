import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../auth.service';

export type SheepSex = 'EWE' | 'RAM' | 'LAMB';
export type SheepLifeStatus = 'ACTIVE' | 'SOLD' | 'DECEASED';
export type SheepHealthStatus = 'GOOD' | 'WATCH' | 'TREATMENT' | 'QUARANTINE';
export type SheepPregnancyStatus = 'PREGNANT' | 'DELIVERED' | 'NOT_PREGNANT' | 'LOST';

export interface SaveSheepRequest {
  tagNumber: string;
  name: string;
  breed: string;
  sex: SheepSex;
  birthDate: string | null;
  acquiredOn: string | null;
  weightKg: number | null;
  lifeStatus: SheepLifeStatus;
  healthStatus: SheepHealthStatus;
  healthNotes: string;
  notes: string;
}

export interface SavePregnancyRequest {
  matedOn: string;
  ramTag: string;
  status: SheepPregnancyStatus;
  lambedOn: string | null;
  lambCount: number | null;
  notes: string;
}

export interface SheepPregnancy extends SavePregnancyRequest {
  id: number;
  expectedDeliveryOn: string;
}

export interface SheepRecord extends SaveSheepRequest {
  id: number;
  pregnancies: SheepPregnancy[];
}

@Injectable({ providedIn: 'root' })
export class SheepApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/sheep`;

  list(): Promise<SheepRecord[]> {
    return firstValueFrom(this.http.get<SheepRecord[]>(this.url));
  }

  create(data: SaveSheepRequest): Promise<SheepRecord> {
    return firstValueFrom(this.http.post<SheepRecord>(this.url, data));
  }

  update(id: number, data: SaveSheepRequest): Promise<SheepRecord> {
    return firstValueFrom(this.http.put<SheepRecord>(`${this.url}/${id}`, data));
  }

  delete(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url}/${id}`));
  }

  createPregnancy(sheepId: number, data: SavePregnancyRequest): Promise<SheepPregnancy> {
    return firstValueFrom(this.http.post<SheepPregnancy>(`${this.url}/${sheepId}/pregnancies`, data));
  }

  updatePregnancy(
    sheepId: number,
    pregnancyId: number,
    data: SavePregnancyRequest,
  ): Promise<SheepPregnancy> {
    return firstValueFrom(
      this.http.put<SheepPregnancy>(`${this.url}/${sheepId}/pregnancies/${pregnancyId}`, data),
    );
  }

  deletePregnancy(sheepId: number, pregnancyId: number): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.url}/${sheepId}/pregnancies/${pregnancyId}`),
    );
  }
}
