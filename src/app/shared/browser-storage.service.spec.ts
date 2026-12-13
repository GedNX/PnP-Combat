import { BrowserStorageService } from './browser-storage.service';

describe('BrowserStorageService', () => {
  let service: BrowserStorageService;

  beforeEach(() => {
    localStorage.clear();
    service = new BrowserStorageService();
  });

  it('round-trips JSON values and returns a fallback for malformed JSON', () => {
    const value = { round: 3, names: ['Ada', 'Borin'] };
    service.write('test-value', value);

    expect(service.read<unknown>('test-value', null)).toEqual(value);

    localStorage.setItem('test-value', '{broken');
    expect(service.read('test-value', { fallback: true })).toEqual({
      fallback: true,
    });
  });

  it('reads and writes text and removes stored values', () => {
    service.writeText('test-text', 'light');
    expect(service.readText('test-text')).toBe('light');

    service.remove('test-text');
    expect(service.readText('test-text')).toBeNull();
  });
});
