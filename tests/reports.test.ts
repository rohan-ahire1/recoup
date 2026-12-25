import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'recoup-reports-'));
const { enterBusiness } = await import('../lib/tenant');
const accounts = await import('../lib/accounts');
enterBusiness(accounts.tenantOf(accounts.createBusiness({ name: 'Test' })));
const { run } = await import('../lib/db');
const svc = await import('../lib/service');

const T0 = Date.parse('2026-09-01T15:00:00Z');

/** One customer with one chased invoice. Returns the case id. */
function chased(name: string, cents: number) {
  const customer = run('INSERT INTO customers (name, pay_token, created_at) VALUES (?, ?, ?)', name, `tok-${name}`, T0).id;
  const c = run("INSERT INTO cases (customer_id, status, started_at, created_at, updated_at) VALUES (?, 'active', ?, ?, ?)", customer, T0, T0, T0).id;
  run(
    "INSERT INTO invoices (customer_id, number, amount_cents, due_date, status, case_id, created_at, updated_at) VALUES (?, ?, ?, '2026-08-01', 'open', ?, ?, ?)",
    customer, `INV-${name}`, cents, c, T0, T0,
  );
  const message = (status: string, tone: string | null, caseId: number | null = c) =>
    run(
      "INSERT INTO messages (customer_id, case_id, channel, direction, tone, body, status, created_at) VALUES (?, ?, 'email', 'outbound', ?, 'Hi', ?, ?)",
      customer, caseId, tone, status, T0,
    );
  return message;
}

describe('recovery by tone', () => {
  it('files each case under the tone of its last sent message', () => {
    const a = chased('A', 10_000);
    const b = chased('B', 20_000);
    const c = chased('C', 40_000);
    // Mixed order on purpose: neither the first message nor the alphabetically last tone may win.
    a('sent', 'Professional');
    b('sent', 'Firm');
    a('sent', 'Friendly');
    b('sent', 'Professional');
    // None of these count: no tone, not sent, or not part of a case.
    a('sent', null);
    a('ready', 'Firm');
    b('skipped', 'Firm');
    c('ready', 'Firm');
    c('sent', 'Firm', null);

    expect(svc.breakdowns(T0).byTone).toEqual([
      { label: 'Professional', chased: 20_000, recovered: 0, cases: 1 },
      { label: 'Friendly', chased: 10_000, recovered: 0, cases: 1 },
    ]);
  });
});
