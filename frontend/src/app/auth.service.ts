import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

export interface UserIdentity {
  id: number;
  displayName: string;
  email: string;
  role: 'USER' | 'ADMIN';
}

export const API_BASE_URL = '/api';

interface CsrfResponse {
  token: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly user = signal<UserIdentity | null>(null);

  async signIn(email: string, password: string): Promise<void> {
    const csrf = await firstValueFrom(
      this.http.get<CsrfResponse>(`${API_BASE_URL}/auth/csrf`, { withCredentials: true }),
    );
    const user = await firstValueFrom(
      this.http.post<UserIdentity>(
        `${API_BASE_URL}/auth/login`,
        { email, password },
        {
          headers: new HttpHeaders({ 'X-XSRF-TOKEN': csrf.token }),
          withCredentials: true,
        },
      ),
    );

    this.user.set(user);
    await this.router.navigateByUrl('/home');
  }

  async signOut(): Promise<void> {
    const csrf = await firstValueFrom(
      this.http.get<CsrfResponse>(`${API_BASE_URL}/auth/csrf`, { withCredentials: true }),
    );
    await firstValueFrom(
      this.http.post<void>(
        `${API_BASE_URL}/auth/logout`,
        {},
        {
          headers: new HttpHeaders({ 'X-XSRF-TOKEN': csrf.token }),
          withCredentials: true,
        },
      ),
    );
    this.user.set(null);
    await this.router.navigateByUrl('/login');
  }
}
