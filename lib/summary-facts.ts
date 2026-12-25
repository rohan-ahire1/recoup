import { all, get } from './db';
import {
  getOpenCase,
  lastActivity,
  listAllInvoices,
  listCustomerInvoices,
  listInstallments,
  listOpenCases,
  listReadyMessages,
  readyMessageForCase,
  sentKeys,
} from './repo';
import type { Case, Installment, Invoice, Message } from './types';

/** Everything a customer's summary is worked out from. */
export interface SummaryFacts {
  /** Newest due date first. */
  invoices: Invoice[];
  openCase: Case | undefined;
  /** These three belong to the open case, and are empty without one. */
  ready: Message | undefined;
  sentKeys: Set<string>;
  installments: Installment[];
  lastActivityAt: number | null;
  lastReply: string | null;
  recoveredCents: number;
}

export function customerFacts(customerId: number): SummaryFacts {
  const openCase = getOpenCase(customerId);
  return {
    invoices: listCustomerInvoices(customerId),
    openCase,
    ready: openCase && readyMessageForCase(openCase.id),
    sentKeys: openCase ? sentKeys(openCase.id) : new Set(),
    installments: openCase ? listInstallments(openCase.id) : [],
    lastActivityAt: lastActivity(customerId),
    lastReply:
      get<{ body: string }>(
        "SELECT body FROM messages WHERE customer_id = ? AND direction = 'inbound' ORDER BY created_at DESC, id DESC LIMIT 1",
        customerId,
      )?.body ?? null,
    recoveredCents:
      get<{ s: number | null }>('SELECT SUM(amount_cents) AS s FROM payments WHERE customer_id = ? AND case_id IS NOT NULL', customerId)?.s ?? 0,
  };
}

function groupBy<T>(rows: T[], key: (row: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/**
 * The same facts for every customer at once, in a fixed number of queries however many there are.
 * Must agree with customerFacts: tests/summaries.test.ts compares the two.
 */
export function allCustomerFacts(): (customerId: number) => SummaryFacts {
  const invoices = groupBy(listAllInvoices(), (i) => i.customerId);
  // Both lists are oldest first, so the newest one wins its place in the map.
  const openCases = new Map(listOpenCases().map((c) => [c.customerId, c]));
  const ready = new Map(listReadyMessages().map((m) => [m.caseId, m]));
  const keys = groupBy(
    all<{ caseId: number; k: string }>(
      `SELECT m.case_id AS caseId, m.action_key AS k FROM cases c JOIN messages m ON m.case_id = c.id
       WHERE c.status != 'resolved' AND m.action_key IS NOT NULL`,
    ),
    (r) => r.caseId,
  );
  const installments = groupBy(
    all<Installment>(
      `SELECT i.id, i.case_id AS caseId, i.seq, i.amount_cents AS amountCents, i.due_at AS dueAt, i.paid_at AS paidAt
       FROM cases c JOIN installments i ON i.case_id = c.id WHERE c.status != 'resolved' ORDER BY i.case_id, i.seq`,
    ).map((r) => ({ ...r })),
    (i) => i.caseId,
  );
  const lastActivityAt = new Map(
    all<{ customerId: number; t: number }>(
      `SELECT customerId, MAX(t) AS t FROM (
         SELECT customer_id AS customerId, MAX(created_at) AS t FROM events GROUP BY customer_id
         UNION ALL SELECT customer_id, MAX(COALESCE(sent_at, created_at)) FROM messages GROUP BY customer_id)
       GROUP BY customerId`,
    ).map((r) => [r.customerId, r.t]),
  );
  const lastReply = new Map(
    all<{ customerId: number; body: string }>(
      `SELECT customerId, body FROM (
         SELECT customer_id AS customerId, body, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC, id DESC) AS n
         FROM messages WHERE direction = 'inbound') WHERE n = 1`,
    ).map((r) => [r.customerId, r.body]),
  );
  const recovered = new Map(
    all<{ customerId: number; s: number }>(
      'SELECT customer_id AS customerId, SUM(amount_cents) AS s FROM payments WHERE case_id IS NOT NULL GROUP BY customer_id',
    ).map((r) => [r.customerId, r.s]),
  );

  return (customerId) => {
    const openCase = openCases.get(customerId);
    return {
      invoices: invoices.get(customerId) ?? [],
      openCase,
      ready: openCase && ready.get(openCase.id),
      sentKeys: new Set(openCase && keys.get(openCase.id)?.map((r) => r.k)),
      installments: (openCase && installments.get(openCase.id)) ?? [],
      lastActivityAt: lastActivityAt.get(customerId) ?? null,
      lastReply: lastReply.get(customerId) ?? null,
      recoveredCents: recovered.get(customerId) ?? 0,
    };
  };
}
