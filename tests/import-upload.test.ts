import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { previewLine, readUpload } from '../lib/import-upload';

const csv = 'customer,invoice,amount,due\nZoë’s Café,1,$10.00,2026-01-01\n';
const post = (body: BodyInit, headers: Record<string, string> = {}, query = '') =>
  new Request(`http://localhost/api/import${query}`, { method: 'POST', headers: { 'content-type': 'text/csv', ...headers }, body });
const gzip = { 'content-encoding': 'gzip' };
const squeeze = (s: string) => new Uint8Array(gzipSync(s));

describe('import uploads', () => {
  it('read the same file plain, squeezed or as JSON', async () => {
    const json = { 'content-type': 'application/json' };
    expect(await readUpload(post(csv, {}, '?dryRun=1'))).toEqual({ csv, dryRun: true });
    expect(await readUpload(post(squeeze(csv), gzip))).toEqual({ csv, dryRun: false });
    expect(await readUpload(post(JSON.stringify({ csv, dryRun: true }), json))).toEqual({ csv, dryRun: true });
    expect(await readUpload(post(squeeze(JSON.stringify({ csv })), { ...json, ...gzip }))).toEqual({ csv, dryRun: false });
  });

  it('hold the 5 MB limit for the unpacked file', async () => {
    const bomb = squeeze('a'.repeat(50_000_000));
    expect(bomb.byteLength).toBeLessThan(100_000);
    await expect(readUpload(post(bomb, gzip))).rejects.toMatchObject({ status: 413 });
    await expect(readUpload(post(squeeze('a'.repeat(5_000_001)), gzip))).rejects.toMatchObject({ status: 413 });
    await expect(readUpload(post('a'.repeat(5_000_001)))).rejects.toMatchObject({ status: 413 });
    expect((await readUpload(post(squeeze('a'.repeat(5_000_000)), gzip))).csv).toHaveLength(5_000_000);
  });

  it('turn away empty and broken files', async () => {
    await expect(readUpload(post(squeeze('  \n'), gzip))).rejects.toMatchObject({ status: 400 });
    await expect(readUpload(post(squeeze(csv).slice(0, 30), gzip))).rejects.toMatchObject({ status: 400 });
    await expect(readUpload(post(csv, gzip))).rejects.toMatchObject({ status: 400 });
  });

  it('send back only what the table shows, with a name for unreadable rows', () => {
    const line = previewLine({ line: 3, raw: { client: 'Nobody', x: 'y' }, invoice: null, errors: ['No amount'], warnings: [], duplicate: false, existingCustomer: false });
    expect(line).toEqual({ line: 3, customer: 'Nobody', invoice: null, errors: ['No amount'], warnings: [], duplicate: false, existingCustomer: false });
  });
});
