import { describe, expect, it } from 'vitest';
import { filterQuery, paginate } from '../lib/paging';

const list = Array.from({ length: 250 }, (_, i) => i + 1);

describe('list pages', () => {
  it('cover every row exactly once', () => {
    const seen = [1, 2, 3].flatMap((n) => paginate(list, String(n)).rows);
    expect(seen).toEqual(list);
    expect(paginate(list, '3')).toMatchObject({ page: 3, pages: 3, total: 250 });
  });

  it('show the nearest real page for a bad or stale page number', () => {
    for (const bad of [undefined, '', '0', '-4', 'abc', '1e999x']) expect(paginate(list, bad).page).toBe(1);
    expect(paginate(list, '2.9').page).toBe(2);
    // The last row of page 3 was paid while a filter was on, so page 3 is gone.
    expect(paginate(list.slice(0, 200), '3')).toMatchObject({ page: 2, rows: list.slice(100, 200) });
    expect(paginate(list, 'Infinity').page).toBe(3);
  });

  it('is one page when everything fits, or when there is nothing', () => {
    expect(paginate(list.slice(0, 100), undefined).pages).toBe(1);
    expect(paginate([], '7')).toEqual({ rows: [], page: 1, pages: 1, total: 0 });
  });

  it('leaves the page out of the filters', () => {
    expect(filterQuery({ q: 'a&b', status: '', page: '4', sort: 'oldest' })).toBe('q=a%26b&sort=oldest');
  });
});
