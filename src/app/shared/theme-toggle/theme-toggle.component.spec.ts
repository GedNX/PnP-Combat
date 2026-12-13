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

    expect(button?.textContent?.trim()).toBe('☀ Hell');
    expect(button?.getAttribute('aria-pressed')).toBe('false');
  });

  it('toggles to light mode and persists the selection', () => {
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    );
    expect(button?.textContent?.trim()).toBe('☾ Dunkel');
    expect(button?.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('pnp-combat-theme')).toBe('light');
  });
});
