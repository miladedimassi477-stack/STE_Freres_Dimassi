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

    await harness.navigateByUrl('/home/tracking-system');
    expect(harness.routeNativeElement?.textContent).toContain('Dépenses du Bureau');
    expect(harness.routeNativeElement?.querySelector('.bureau-users')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('.bureau-history')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.bureau-balance-card')).toBeNull();

    await harness.navigateByUrl('/home/bank');
    expect(harness.routeNativeElement?.textContent).toContain('Solde disponible');

    await harness.navigateByUrl('/home/loans');
    expect(harness.routeNativeElement?.textContent).toContain('Prêts reçus');

    await harness.navigateByUrl('/home/billing');
    expect(harness.routeNativeElement?.textContent).toContain('Documents commerciaux');
    expect(
      harness.routeNativeElement?.querySelector('[name="documentType"] option[value="CAROSSAGE"]'),
    ).toBeNull();

    await harness.navigateByUrl('/home/purchases');
    expect(harness.routeNativeElement?.textContent).toContain('Factures reçues');

    await harness.navigateByUrl('/home/carrossage');
    expect(harness.routeNativeElement?.textContent).toContain('Annexe B');

    await harness.navigateByUrl('/home/sheep');
    expect(harness.routeNativeElement?.textContent).toContain('Suivi des ovins');

    await harness.navigateByUrl('/home/gallery');
    expect(harness.routeNativeElement?.textContent).toContain('Nos réalisations');
  });

  it('redirects protected service pages to login when signed out', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/home/hrms');

    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
