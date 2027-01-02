import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  let component: Home;
  let fixture: ComponentFixture<Home>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should list the services and provide clear home navigation', () => {
    const element = fixture.nativeElement as HTMLElement;
    const homeLink = element.querySelector('.nav-link') as HTMLAnchorElement;

    expect(homeLink.getAttribute('href')).toBe('/home#overview');
    expect(element.querySelector('.sidebar-brand img')?.getAttribute('src')).toBe(
      '/pictures/ste-freres-dimassi.png',
    );
    const services = element.querySelectorAll('.service-link');
    expect(services).toHaveLength(10);
    expect(element.querySelector('.service-list')?.textContent).toContain('Personnel');
    expect(element.querySelector('.service-list')?.textContent).toContain('ISUZU');
    expect(element.querySelector('.service-list')?.textContent).toContain('Factures reçues');
    expect(element.querySelector('.service-list')?.textContent).not.toContain('Plateau Spécial');
    expect(element.querySelector('.service-list')?.textContent).toContain('Bureau');
    expect(element.querySelector('.service-list')?.textContent).toContain('Banque');
    expect(element.querySelector('.service-list')?.textContent).toContain(
      'Documents commerciaux',
    );
    expect(element.querySelector('.service-list')?.textContent).toContain('Prêts');
    expect(element.querySelector('.service-list')?.textContent).toContain('Carrossage');
    expect(element.querySelector('.service-list')?.textContent).toContain('Suivi des ovins');
    expect(element.querySelector('.service-list')?.textContent).toContain('Catalogue produits');
    expect(element.querySelectorAll('.service-group')).toHaveLength(4);
    expect(element.querySelector('.service-list')?.textContent).toContain('Équipe & élevage');
    expect(element.querySelector('.service-list')?.textContent).toContain('Finances');
    expect(element.querySelector('.service-list')?.textContent).toContain('Atelier & véhicules');
    expect(element.querySelector('.service-count')?.getAttribute('aria-label')).toBe('10 services');
  });

  it('should route each service to its own page', () => {
    const element = fixture.nativeElement as HTMLElement;
    const serviceLinks = element.querySelectorAll('.service-link');

    expect(serviceLinks[0].getAttribute('href')).toBe('/home/hrms');
    expect(serviceLinks[1].getAttribute('href')).toBe('/home/sheep');
    expect(serviceLinks[2].getAttribute('href')).toBe('/home/bureau');
    expect(serviceLinks[3].getAttribute('href')).toBe('/home/purchases');
    expect(serviceLinks[4].getAttribute('href')).toBe('/home/bank');
    expect(serviceLinks[5].getAttribute('href')).toBe('/home/loans');
    expect(serviceLinks[6].getAttribute('href')).toBe('/home/isuzu');
    expect(serviceLinks[7].getAttribute('href')).toBe('/home/carrossage');
    expect(serviceLinks[8].getAttribute('href')).toBe('/home/billing');
    expect(serviceLinks[9].getAttribute('href')).toBe('/home/gallery');
    expect(element.querySelector('.service-copy[routerLink]')).toBeNull();
  });

  it('should open and close the mobile navigation menu', () => {
    const element = fixture.nativeElement as HTMLElement;
    const toggle = element.querySelector('.menu-toggle') as HTMLButtonElement;

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('.sidebar')?.classList.contains('sidebar-open')).toBe(true);

    element.querySelector('.sidebar-backdrop')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('.sidebar')?.classList.contains('sidebar-open')).toBe(false);
  });
});
