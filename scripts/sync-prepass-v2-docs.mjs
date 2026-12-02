// Mirrors docs/prepass-reporting-v2/* into the table public.prepass_v2_docs (project "PrePass Ad Assistant"),
// so agents that cannot open this repo (for example Hermes, on any model) can read the same documentation.
// The repo is the source of truth. Run by .github/workflows/sync-prepass-v2-docs.yml after each merge to main.
// Needs: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (the PrePass project). Use --dry-run to list what would be written.
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const DIR = 'docs/prepass-reporting-v2';
const ORDER = ['README', 'agent-brief', 'architecture', 'attribution-logic', 'enrollment-capture', 'data-dictionary', 'runbooks', 'qa-and-health', 'decisions-and-lessons', 'known-gaps', 'verify-docs'];
const dry = process.argv.includes('--dry-run');

const docs = readdirSync(DIR)
  .filter((f) => f.endsWith('.md') || f.endsWith('.sql'))
  .map((f) => {
    const slug = path.basename(f, path.extname(f));
    const body = readFileSync(path.join(DIR, f), 'utf8');
    const heading = body.split('\n').find((l) => l.startsWith('# '));
    return {
      slug,
      title: heading ? heading.replace(/^#\s+/, '') : slug,
      sort: ORDER.includes(slug) ? ORDER.indexOf(slug) : 100,
      body,
      content_sha: createHash('sha256').update(body).digest('hex'),
      source_commit: process.env.GITHUB_SHA ?? null,
      updated_at: new Date().toISOString(),
    };
  });

if (!docs.length) throw new Error('no docs found in ' + DIR);
if (dry) {
  for (const d of docs) console.log(String(d.sort).padStart(3), d.slug.padEnd(24), d.body.length, 'chars', '|', d.title);
  process.exit(0);
}

const base = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

const up = await fetch(`${base}/rest/v1/prepass_v2_docs?on_conflict=slug`, {
  method: 'POST',
  headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify(docs),
});
if (!up.ok) throw new Error(`upsert failed ${up.status}: ${await up.text()}`);

// remove pages that no longer exist in the repo
const have = await fetch(`${base}/rest/v1/prepass_v2_docs?select=slug`, { headers });
if (!have.ok) throw new Error(`list failed ${have.status}`);
const keep = new Set(docs.map((d) => d.slug));
for (const row of await have.json()) {
  if (!keep.has(row.slug)) {
    const del = await fetch(`${base}/rest/v1/prepass_v2_docs?slug=eq.${encodeURIComponent(row.slug)}`, { method: 'DELETE', headers });
    if (!del.ok) throw new Error(`delete ${row.slug} failed ${del.status}`);
    console.log('removed', row.slug);
  }
}
console.log(`synced ${docs.length} pages`);
