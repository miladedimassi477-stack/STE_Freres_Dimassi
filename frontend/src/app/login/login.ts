import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../auth.service';

@Component({
  imports: [FormsModule],
  selector: 'app-login',
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(AuthService);

  email = '';
  password = '';
  readonly loading = signal(false);
  readonly errorMessage = signal('');

  async signIn(): Promise<void> {
    if (this.loading()) {
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');

    try {
      await this.auth.signIn(this.email.trim(), this.password);
    } catch (error: unknown) {
      this.errorMessage.set(this.getErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return 'Adresse e-mail ou mot de passe incorrect.';
      }
      if (error.status === 0) {
        return 'Le serveur de connexion est indisponible. Réessayez plus tard.';
      }
    }

    return 'La connexion a échoué. Réessayez ou contactez votre administrateur.';
  }
}
