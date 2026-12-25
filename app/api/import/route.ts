import { NextResponse } from 'next/server';
import { requireBusiness } from '@/lib/auth';
import { previewLine, readUpload, UploadError } from '@/lib/import-upload';
import { allow } from '@/lib/rate-limit';
import { importCsv, previewImport } from '@/lib/service';
import { enterBusiness } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const MAX_ROWS = 10_000;

/** POST { csv, dryRun? } as JSON, or a raw text/csv body with ?dryRun=1. Either can be gzipped (Content-Encoding: gzip). */
export async function POST(req: Request) {
  const { businessId } = enterBusiness(await requireBusiness());
  if (!allow(`import:${businessId}`, 60, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many imports at once. Wait a few minutes and try again.' }, { status: 429 });
  }
  let upload;
  try {
    upload = await readUpload(req);
  } catch (err) {
    if (err instanceof UploadError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  const { csv, dryRun } = upload;

  let lines = 0;
  for (let i = csv.indexOf('\n'); i !== -1 && lines <= MAX_ROWS; i = csv.indexOf('\n', i + 1)) lines++;
  if (lines > MAX_ROWS) {
    return NextResponse.json({ error: `That file has more than ${MAX_ROWS.toLocaleString('en-US')} rows. Split it into smaller files.` }, { status: 413 });
  }

  if (dryRun) {
    const preview = previewImport(csv);
    return NextResponse.json({ ...preview, rows: preview.rows.map(previewLine) });
  }
  const result = await importCsv(csv);
  if (result.missingColumns.length) {
    return NextResponse.json({ error: `Missing columns: ${result.missingColumns.join(', ')}`, ...result }, { status: 400 });
  }
  return NextResponse.json(result);
}
