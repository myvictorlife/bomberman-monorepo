import { TestBed } from '@angular/core/testing';
import { VIEW_STORAGE_KEY, ViewSettingsService } from './view-settings.service';

describe('ViewSettingsService', () => {
  const service = () => TestBed.inject(ViewSettingsService);

  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  afterEach(() => vi.restoreAllMocks());

  it('draws flat until told otherwise, then remembers the choice', () => {
    expect(service().view()).toBe('2d');
    service().setView('3d');
    TestBed.tick();
    expect(localStorage.getItem(VIEW_STORAGE_KEY)).toBe('3d');

    TestBed.resetTestingModule();
    expect(service().view()).toBe('3d');
  });

  it('falls back to the flat view on anything it does not recognise', () => {
    localStorage.setItem(VIEW_STORAGE_KEY, '4d');
    expect(service().view()).toBe('2d');
  });

  it('keeps working when storage is unavailable', () => {
    for (const method of ['getItem', 'setItem'] as const)
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('blocked');
      });
    expect(service().view()).toBe('2d');
    service().setView('3d');
    TestBed.tick();
    expect(service().view()).toBe('3d');
  });
});
