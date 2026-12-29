// Run from the repository root with Node 24: node --import tsx scripts/check-spartaco-paid-card-pdf.ts
// Requires Chrome (PUPPETEER_EXECUTABLE_PATH optional) and Python's pymupdf.
// Uses only synthetic inventory; private report acceptance belongs in external QA artifacts.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import puppeteer from 'puppeteer-core';
import { loadSpartacoPdfPage } from '../src/lib/spartaco-pdf';

async function main() {
  const dir = process.env.PDF_QA_ARTIFACT_DIR || '/tmp/spartaco-paid-card-pdf';
  await mkdir(dir, { recursive: true });
  const root = process.cwd();
  const bundle = await build({
    stdin: { resolveDir: root, loader: 'tsx', contents: `
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import Section from './src/components/SpartacoMetaAdsSection';
      import {SpartacoPdfContext} from './src/components/SpartacoPdfContext';
      const ads = Array.from({length: 15}, (_, i) => ({
        adId: 'fixture-'+i, brand: 'Fixture',
        adName: 'Fixture card '+i, headline: 'InventoryMarker'+(i+1)+'End',
        primaryText: 'CardStart'+(i+1)+'End '+ 'Longer saved ad copy needs enough room for the full creative and footer. '.repeat(3), campaignName: 'Fixture campaign with a full-length saved campaign label',
        adsetName: 'CardBottom'+(i+1)+'End', cost: 15-i, clicks: 1, impressions: 100,
        leads: 0, purchases: 0, destinationUrl: '', ctaType: '', isVideo: false,
        finalCreativeLink: location.origin + '/fixture.svg'
      }));
      createRoot(document.getElementById('app')).render(
        <SpartacoPdfContext.Provider value={new URLSearchParams(location.search).get('pdf') === '1'}>
          <main data-spartaco-pdf-ready="/dashboard/spartaco/wrapups/fixture">
            <style>{'@media print { [data-spartaco-pdf-ready] * { box-shadow: none !important; backdrop-filter: none !important; } }'}</style>
            <h1>Paid card PDF regression fixture</h1>
            <div style={{height: 180}}>Earlier report content</div>
            <Section ads={ads} brand="Fixture" mode="LEAD" />
          </main>
        </SpartacoPdfContext.Provider>);
    ` }, bundle: true, write: false, format: 'iife', define: { 'process.env.NODE_ENV': '"production"' },
  });
  const css = (await postcss([tailwind({ base: root })]).process(await readFile('src/app/globals.css', 'utf8'), { from: `${root}/src/app/globals.css` })).css;
  const server = createServer((req, res) => {
    if (req.url === '/fixture.svg') { res.setHeader('content-type', 'image/svg+xml'); res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"><rect width="1200" height="1200" fill="#0B4A31"/><circle cx="600" cy="600" r="400" fill="#EB541E"/></svg>'); }
    else if (req.url === '/fixture.js') { res.setHeader('content-type', 'application/javascript'); res.end(bundle.outputFiles[0].text); }
    else { res.setHeader('content-type', 'text/html'); res.end(`<html><head><style>${css}</style></head><body><div id="app"></div><script src="/fixture.js"></script></body></html>`); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/google/chrome/chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], headless: true, defaultViewport: { width: 1440, height: 1800 } });
  try {
    const page = await browser.newPage();
    await loadSpartacoPdfPage(page, new URL(`http://127.0.0.1:${port}/dashboard/spartaco/wrapups/fixture?pdf=1`), Date.now() + 35000);
    // No Show all interaction. Exercise the real loader, component and production CSS.
    assert.equal(await page.evaluate(() => document.body.innerText.includes('Show all')), false);
    await page.pdf({ path: `${dir}/paid-card-inventory.pdf`, waitForFonts: false, format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true, margin: { top: '12mm', right: '10mm', bottom: '12mm', left: '10mm' } });
    const result = JSON.parse(execFileSync('python3', ['-c', `
import json, sys, pymupdf
pdf = pymupdf.open(sys.argv[1])
pages = [p.get_text() for p in pdf]
checks = []
for i in range(1, 16):
    start = [n for n, text in enumerate(pages) if f'CardStart{i}End' in text]
    end = [n for n, text in enumerate(pages) if f'CardBottom{i}End' in text]
    headline = [n for n, text in enumerate(pages) if f'InventoryMarker{i}End' in text]
    checks.append(dict(card=i, start=start, end=end, headline=headline, intact=len(start)==1 and start==end==headline))
print(json.dumps(dict(pages=len(pdf), cards=checks)))
`, `${dir}/paid-card-inventory.pdf`], { encoding: 'utf8' }));
    await writeFile(`${dir}/paid-card-inventory.json`, JSON.stringify(result, null, 2));
    for (const card of result.cards) assert.equal(card.intact, true, `Card ${card.card} missing or split across PDF pages: ${JSON.stringify(card)}`);
    console.log(JSON.stringify(result));
  } finally { await browser.close(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
