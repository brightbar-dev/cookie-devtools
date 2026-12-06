import type { ExportFormat } from './export';

// Which cookies the Cookies list shows: the current site (the default), or every site in the browser.
export type CookieScope = 'site' | 'all';

export interface ScopeControls {
  /** Add needs a site: the editor is filled in with its domain and writes to its URL. */
  add: boolean;
  /** Delete All clears what the list shows of one site. Across sites, cookies are picked one by one. */
  deleteAll: boolean;
  /** Export takes whatever the list holds, so it needs no page in All sites. */
  export: boolean;
}

/**
 * Which toolbar controls work in each scope. `hasSite` is whether the page has a site with cookies;
 * `withheld` is whether Chrome withholds this extension's access to that site.
 */
export function scopeControls(scope: CookieScope, page: { hasSite: boolean; withheld: boolean }): ScopeControls {
  const siteReady = page.hasSite && !page.withheld;
  if (scope === 'all') return { add: siteReady, deleteAll: false, export: true };
  return { add: siteReady, deleteAll: siteReady, export: siteReady };
}

/** The host an export is named for: the site, or '' (named all-sites) when the list covers every site. */
export function exportHostFor(scope: CookieScope, siteHost: string): string {
  return scope === 'all' ? '' : siteHost;
}

/**
 * Whether an export format can stand for the cookies of every site. Curl and a Cookie header write one
 * line of name=value pairs with no domain, so every site's cookies would be sent to one URL. JSON and
 * the Netscape file keep each cookie's domain.
 */
export function formatAllowedForScope(format: ExportFormat, scope: CookieScope): boolean {
  return scope === 'site' || format === 'json' || format === 'netscape';
}
