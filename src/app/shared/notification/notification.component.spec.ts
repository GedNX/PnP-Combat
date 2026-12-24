import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NotificationService } from '../notification.service';
import { NotificationComponent } from './notification.component';

describe('NotificationComponent', () => {
  let fixture: ComponentFixture<NotificationComponent>;
  let notification: NotificationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationComponent],
    }).compileComponents();
    notification = TestBed.inject(NotificationService);
    fixture = TestBed.createComponent(NotificationComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    notification.dismiss();
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('announces success without moving focus and supports dismissal', () => {
    notification.showSuccess('Vorlage gespeichert.');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const message = element.querySelector<HTMLElement>('[role="status"]');
    expect(message?.textContent).toContain('Vorlage gespeichert.');
    expect(message?.getAttribute('aria-live')).toBe('polite');
    expect(message?.getAttribute('aria-atomic')).toBe('true');
    element
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Meldung schliessen"]',
      )
      ?.click();
    fixture.detectChanges();

    expect(element.querySelector('[role="status"]')).toBeNull();
    expect(notification.message()).toBeNull();
  });

  it('clears after five seconds and restarts the timer for repeated messages', () => {
    vi.useFakeTimers();
    notification.showSuccess('Vorlage gespeichert.');
    vi.advanceTimersByTime(4000);
    notification.showSuccess('Vorlage aktualisiert.');
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();

    expect(notification.message()).toBe('Vorlage aktualisiert.');

    vi.advanceTimersByTime(4000);
    fixture.detectChanges();
    expect(notification.message()).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="status"]'),
    ).toBeNull();
  });

  it('shows only the in-dialog notice while a native dialog is open', () => {
    notification.setDialogOpen(true);
    notification.showSuccess('Vorlage gespeichert.');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="status"]'),
    ).toBeNull();

    const dialogFixture = TestBed.createComponent(NotificationComponent);
    dialogFixture.componentRef.setInput('insideDialog', true);
    dialogFixture.detectChanges();
    expect(
      (dialogFixture.nativeElement as HTMLElement).querySelector(
        '[role="status"]',
      )?.textContent,
    ).toContain('Vorlage gespeichert.');
    dialogFixture.destroy();
  });
});
