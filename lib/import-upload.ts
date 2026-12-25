import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import type { PreviewRow } from './service';

const MAX_BYTES = 5_000_000;
/** Room for JSON escaping and accented letters around a file that is just within the limit. */
const MAX_BODY = MAX_BYTES * 1.1;
const unzip = promisify(gunzip);

export class UploadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
const tooLarge = () => new UploadError('That file is too large (5 MB max).', 413);

/** The spreadsheet in an import request. The size limit holds for the file itself, however well it was squeezed. */
export async function readUpload(req: Request): Promise<{ csv: string; dryRun: boolean }> {
  if (Number(req.headers.get('content-length')) > MAX_BODY) throw tooLarge();
  let text: string;
  if (req.headers.get('content-encoding') === 'gzip') {
    try {
      // Stops unpacking at the limit, so a tiny file can't grow into something that fills memory.
      text = (await unzip(await req.arrayBuffer(), { maxOutputLength: MAX_BODY })).toString('utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') throw tooLarge();
      throw new UploadError('That file didn’t arrive in one piece. Try again.', 400);
    }
  } else {
    text = await req.text();
  }

  let csv = text;
  let dryRun = new URL(req.url).searchParams.get('dryRun') === '1';
  if (req.headers.get('content-type')?.includes('application/json')) {
    const body = JSON.parse(text) as { csv?: string; dryRun?: boolean };
    csv = body.csv ?? '';
    dryRun = dryRun || Boolean(body.dryRun);
  }
  if (!csv.trim()) throw new UploadError('The file is empty.', 400);
  if (csv.length > MAX_BYTES) throw tooLarge();
  return { csv, dryRun };
}

/** Only what the preview table shows. Every parsed column of every row made the answer several times bigger than the file. */
export function previewLine({ line, raw, invoice, errors, warnings, duplicate, existingCustomer }: PreviewRow) {
  return {
    line,
    customer: invoice?.customerName ?? Object.values(raw)[0],
    invoice: invoice && {
      customerType: invoice.customerType,
      invoiceNumber: invoice.invoiceNumber,
      description: invoice.description,
      amountCents: invoice.amountCents,
      dueDate: invoice.dueDate,
      paid: invoice.paid,
      paidDate: invoice.paidDate,
    },
    errors,
    warnings,
    duplicate,
    existingCustomer,
  };
}
export type PreviewLine = ReturnType<typeof previewLine>;
