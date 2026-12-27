import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from './auth.service';
import { routes } from './app.routes';

describe('service routes', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter(routes)],
    }).compileComponents();
  });

  it('renders each service page inside the authenticated Home shell', async () => {
    const auth = TestBed.inject(AuthService);
    auth.user.set({ id: 1, displayName: 'Test User', email: 'test@example.com', role: 'USER' });
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/home/hrms');
    expect(harness.routeNativeElement?.textContent).toContain('Gestion de l’équipe');

    await harness.navigateByUrl('/home/isuzu');
    expect(harness.routeNativeElement?.textContent).toContain(
      'Véhicules, chèques et bons de livraison',
    );

    await harness.navigateByUrl('/home/plateau-special');
    expect(harness.routeNativeElement?.textContent).toContain('Porteurs spéciaux');
    expect(
      harness.routeNativeElement?.querySelector('input[placeholder="Ex. 3,8"]'),
    ).not.toBeNull();
    expect(
      harness.routeNativeElement?.querySelector('input[placeholder="Ex. 2,5"]'),
    ).not.toBeNull();
    expect(
      harness.routeNativeElement?.querySelector('.plateau-description-field textarea'),
    ).not.toBeNull();
    expect(
      harness.routeNativeElement?.querySelector('button[aria-controls="devis-dialog"]')
        ?.textContent,
    ).toContain('Créer un devis général');

    await harness.navigateByUrl('/home/tracking-system');
    expect(harness.routeNativeElement?.textContent).toContain('Solde du Bureau');

    await harness.navigateByUrl('/home/bank');
    expect(harness.routeNativeElement?.textContent).toContain('Solde disponible');

    await harness.navigateByUrl('/home/loans');
    expect(harness.routeNativeElement?.textContent).toContain('Prêts reçus');

    await harness.navigateByUrl('/home/billing');
    expect(harness.routeNativeElement?.textContent).toContain('Documents commerciaux');

    await harness.navigateByUrl('/home/carrossage');
    expect(harness.routeNativeElement?.textContent).toContain('Annexe B');
  });

  it('redirects protected service pages to login when signed out', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/home/hrms');

    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
