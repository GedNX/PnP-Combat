import { TestBed } from '@angular/core/testing';
import { provideRouter, withHashLocation } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('app routes', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
  });

  const createHarness = async () => {
    await TestBed.configureTestingModule({
      providers: [provideRouter(routes, withHashLocation())],
    }).compileComponents();
    return RouterTestingHarness.create();
  };

  it('renders the main deck at the root route', async () => {
    const harness = await createHarness();
    await harness.navigateByUrl('/');

    expect(
      harness.routeNativeElement?.querySelector('.battle-shell'),
    ).not.toBeNull();
  });

  it('renders the display view at /display', async () => {
    const harness = await createHarness();
    await harness.navigateByUrl('/display');

    expect(
      harness.routeNativeElement?.querySelector('.display-shell'),
    ).not.toBeNull();
  });

  it('redirects unknown routes to the main deck', async () => {
    const harness = await createHarness();
    await harness.navigateByUrl('/unknown');

    expect(
      harness.routeNativeElement?.querySelector('.battle-shell'),
    ).not.toBeNull();
  });
});
