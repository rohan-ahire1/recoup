import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeAll, describe, expect, it } from 'vitest';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'recoup-summaries-'));
const { enterBusiness } = await import('../lib/tenant');
const accounts = await import('../lib/accounts');
enterBusiness(accounts.tenantOf(accounts.createBusiness({ name: 'Test' })));

const { run } = await import('../lib/db');
const repo = await import('../lib/repo');
const svc = await import('../lib/service');
const { seedDemo } = await import('../lib/sample');
const { getNow, saveSettings } = await import('../lib/settings');
const { DAY } = await import('../lib/time');

const oneByOne = (now: number) => repo.listCustomers().map((c) => svc.summarizeCustomer(c, now));

function countQueries(fn: () => unknown): number {
  const real = DatabaseSync.prototype.prepare;
  let n = 0;
  DatabaseSync.prototype.prepare = function (sql: string) {
    n++;
    return real.call(this, sql);
  };
  try {
    fn();
  } finally {
    DatabaseSync.prototype.prepare = real;
  }
  return n;
}

/** The list pages load every customer at once; the customer page loads one. They must never disagree. */
describe('customer summaries', () => {
  // The demo business has replies, promises, disputes, plans, drafts and paid history.
  beforeAll(async () => {
    await seedDemo();
  });

  it('come out the same loaded together as one at a time', () => {
    const now = getNow();
    const all = svc.allCustomerSummaries(now);
    // Guard against comparing two empty worlds.
    expect(new Set(all.map((s) => s.state)).size).toBeGreaterThan(5);
    expect(all.some((s) => s.ready)).toBe(true);
    expect(all.some((s) => s.next)).toBe(true);
    expect(all.some((s) => s.lastReply)).toBe(true);
    expect(all.some((s) => s.recoveredCents > 0)).toBe(true);
    for (const at of [now, now + 3 * DAY, now + 40 * DAY]) expect(svc.allCustomerSummaries(at)).toEqual(oneByOne(at));
    // Reports can be handed the summaries a page already has.
    expect(svc.breakdowns(now, all)).toEqual(svc.breakdowns(now));
  });

  it('agree on ties, old drafts, customers without invoices and chosen tones', () => {
    const now = getNow();
    const [a, b] = repo.listCustomers().filter((c) => repo.getOpenCase(c.id));
    const message = (customer: number, caseId: number | null, direction: string, body: string, status: string) =>
      run('INSERT INTO messages (customer_id, case_id, channel, direction, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', customer, caseId, 'email', direction, body, status, now);
    message(a.id, null, 'inbound', 'First', 'received');
    message(a.id, null, 'inbound', 'Second, same moment', 'received');
    message(b.id, repo.getOpenCase(b.id)!.id, 'outbound', 'Older draft', 'ready');
    message(b.id, repo.getOpenCase(b.id)!.id, 'outbound', 'Newer draft', 'ready');
    message(b.id, null, 'outbound', 'No case', 'ready');
    run('INSERT INTO customers (name, pay_token, created_at) VALUES (?, ?, ?)', 'Nothing Yet', 'tok-nothing', now);
    const own = svc.createTemplateSet('Mine', '', repo.builtinSet('friendly').templates, now);
    run('UPDATE customers SET template_set_id = ? WHERE id = ?', own, a.id);

    const byId = (id: number) => svc.allCustomerSummaries(now).find((s) => s.customer.id === id)!;
    expect(byId(a.id).lastReply).toBe('Second, same moment');
    expect(byId(a.id).tone).toMatchObject({ auto: false, set: { name: 'Mine' } });
    expect(byId(b.id).ready?.body).toBe('Newer draft');
    expect(svc.allCustomerSummaries(now)).toEqual(oneByOne(now));

    saveSettings({ defaultTemplateSet: own });
    expect(svc.allCustomerSummaries(now)).toEqual(oneByOne(now));
    saveSettings({ defaultTemplateSet: 9999 }); // a set that is gone falls back to auto
    expect(svc.allCustomerSummaries(now)).toEqual(oneByOne(now));
  });

  it('take the same number of queries however many customers there are', () => {
    const before = countQueries(() => svc.allCustomerSummaries());
    for (let i = 0; i < 50; i++) run('INSERT INTO customers (name, pay_token, created_at) VALUES (?, ?, ?)', `Extra ${i}`, `tok-extra-${i}`, 0);
    expect(countQueries(() => svc.allCustomerSummaries())).toBe(before);
    expect(before).toBeLessThan(20);
  });
});
