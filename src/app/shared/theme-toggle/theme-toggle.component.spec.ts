import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeToggleComponent } from './theme-toggle.component';

describe('ThemeToggleComponent', () => {
  let fixture: ComponentFixture<ThemeToggleComponent>;

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.dataset['theme'] = '';
    await TestBed.configureTestingModule({
      imports: [ThemeToggleComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ThemeToggleComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('shows the dark-mode state initially', () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    );

    expect(button?.textContent?.trim()).toBe('Hell');
    expect(button?.getAttribute('aria-label')).toBe('Hellen Modus aktivieren');
    expect(button?.getAttribute('aria-pressed')).toBe('false');
    expect(button?.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('toggles to light mode and persists the selection', () => {
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    );
    expect(button?.textContent?.trim()).toBe('Dunkel');
    expect(button?.getAttribute('aria-label')).toBe('Dunklen Modus aktivieren');
    expect(button?.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('pnp-combat-theme')).toBe('light');
  });

  it('synchronizes external theme changes and removals', () => {
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'pnp-combat-theme',
        newValue: 'light',
      }),
    );
    fixture.detectChanges();

    let button = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(button?.getAttribute('aria-pressed')).toBe('true');

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'pnp-combat-theme',
        oldValue: 'light',
        newValue: null,
      }),
    );
    fixture.detectChanges();

    button = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(button?.getAttribute('aria-pressed')).toBe('false');
  });
});
