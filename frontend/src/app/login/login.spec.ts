import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService, API_BASE_URL } from '../auth.service';
import { Home } from '../home/home';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'home', component: Home }]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should use the same-origin API path for local and HTTPS access', () => {
    expect(API_BASE_URL).toBe('/api');
  });

  it('should render the company sign-in form and logo', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.company-logo')?.getAttribute('src')).toBe(
      '/pictures/ste-freres-dimassi.png',
    );
    expect(element.querySelector('.logo-glint')?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('.logo-color-overlay')).toBeFalsy();
    expect(element.querySelector('.logo-shadow')?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('.login-panel form')).toBeTruthy();
    expect(element.querySelector('.brand-panel form')).toBeFalsy();
    expect(element.querySelector('.brand-panel')?.children).toHaveLength(1);
    expect(element.querySelector('input[type="email"]')).toBeTruthy();
    expect(element.querySelector('input[type="password"]')).toBeTruthy();
    expect(element.querySelector('button')?.textContent).toContain('Se connecter');
  });

  it('should authenticate and navigate to home', async () => {
    component.email = 'worker@example.com';
    component.password = 'correct-password';

    const signIn = component.signIn();
    const csrf = httpTesting.expectOne(`${API_BASE_URL}/auth/csrf`);
    expect(csrf.request.method).toBe('GET');
    expect(csrf.request.withCredentials).toBe(true);
    csrf.flush({ token: 'test-csrf-token' });
    await Promise.resolve();
    const request = httpTesting.expectOne(`${API_BASE_URL}/auth/login`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('test-csrf-token');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({
      email: 'worker@example.com',
      password: 'correct-password',
    });
    request.flush({ id: 1, displayName: 'Alex Dimassi', email: 'worker@example.com', role: 'USER' });
    await signIn;

    expect(TestBed.inject(Router).url).toBe('/home');
    expect(TestBed.inject(AuthService).user()?.displayName).toBe('Alex Dimassi');
  });

  it('should show a clear message when credentials are rejected', async () => {
    component.email = 'worker@example.com';
    component.password = 'wrong-password';

    const signIn = component.signIn();
    httpTesting.expectOne(`${API_BASE_URL}/auth/csrf`).flush({ token: 'test-csrf-token' });
    await Promise.resolve();
    httpTesting
      .expectOne(`${API_BASE_URL}/auth/login`)
      .flush(
        { message: 'Invalid email or password.' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await signIn;
    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(component.errorMessage()).toContain('incorrect');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'incorrect',
    );
    expect(fixture.nativeElement.querySelector('button')?.textContent).not.toContain('Connexion…');
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
