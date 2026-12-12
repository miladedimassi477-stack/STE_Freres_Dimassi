import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth.service';

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  selector: 'app-home',
  templateUrl: './home.html',
})
export class Home {
  protected readonly auth = inject(AuthService);
  protected readonly sidebarOpen = signal(false);
  protected readonly signOutError = signal('');
  protected get userInitial(): string {
    return this.auth.user()?.displayName.trim().charAt(0).toUpperCase() || 'U';
  }
  protected toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  protected closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  protected showHome(): void {
    this.closeSidebar();
  }

  protected async signOut(): Promise<void> {
    this.signOutError.set('');
    try {
      await this.auth.signOut();
    } catch {
      this.signOutError.set('La déconnexion a échoué. Vérifiez la connexion puis réessayez.');
    }
    this.closeSidebar();
  }
}
