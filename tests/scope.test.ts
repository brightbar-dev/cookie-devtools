import { describe, it, expect } from 'vitest';
import { scopeControls, exportHostFor, formatAllowedForScope } from '../utils/scope';
import { EXPORT_FORMATS, exportFilename } from '../utils/export';

describe('scopeControls', () => {
  const siteReady = { hasSite: true, withheld: false };

  it('keeps every site-scoped control on the current site, as before', () => {
    expect(scopeControls('site', siteReady)).toEqual({ add: true, deleteAll: true, export: true });
  });

  it('turns all of them off on a page without a site, and on a site Chrome withholds', () => {
    expect(scopeControls('site', { hasSite: false, withheld: false })).toEqual({ add: false, deleteAll: false, export: false });
    expect(scopeControls('site', { hasSite: true, withheld: true })).toEqual({ add: false, deleteAll: false, export: false });
  });

  it('keeps Delete All off across sites, where it would clear more than the list says', () => {
    expect(scopeControls('all', siteReady).deleteAll).toBe(false);
    expect(scopeControls('all', { hasSite: false, withheld: false }).deleteAll).toBe(false);
  });

  it('exports across sites without needing a page', () => {
    expect(scopeControls('all', { hasSite: false, withheld: false }).export).toBe(true);
    expect(scopeControls('all', { hasSite: true, withheld: true }).export).toBe(true);
  });

  it('still needs a site to add a cookie, whichever scope the list is in', () => {
    expect(scopeControls('all', { hasSite: false, withheld: false }).add).toBe(false);
    expect(scopeControls('all', { hasSite: true, withheld: true }).add).toBe(false);
    expect(scopeControls('all', siteReady).add).toBe(true);
  });
});

describe('exportHostFor', () => {
  const date = new Date('2026-12-05T12:00:00Z');

  it('names a site export after the site', () => {
    expect(exportHostFor('site', 'app.example.com')).toBe('app.example.com');
    expect(exportFilename('json', exportHostFor('site', 'app.example.com'), date)).toBe('cookies-app.example.com-2026-12-05.json');
  });

  it('names an all-sites export all-sites, whatever page is open', () => {
    expect(exportHostFor('all', 'app.example.com')).toBe('');
    expect(exportFilename('json', exportHostFor('all', 'app.example.com'), date)).toBe('cookies-all-sites-2026-12-05.json');
  });
});

describe('formatAllowedForScope', () => {
  it('offers every format on one site', () => {
    for (const f of EXPORT_FORMATS) expect(formatAllowedForScope(f.id, 'site')).toBe(true);
  });

  it('offers only the formats that keep each cookie’s domain across sites', () => {
    const allowed = EXPORT_FORMATS.filter((f) => formatAllowedForScope(f.id, 'all')).map((f) => f.id);
    expect(allowed.sort()).toEqual(['json', 'netscape']);
  });
});
