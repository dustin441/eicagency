import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const source=readFileSync(new URL('../src/app/dashboard/spartaco/wrapups/[slug]/page.tsx',import.meta.url),'utf8');
test('saved wrap-ups render material methodology and do not equate unclassified traffic with organic',()=>{
 assert.ok(source.includes('data.config.caveats.map('));
 assert.ok(source.includes('Not identified as paid'));
 assert.ok(!source.includes('non-paid campaign landing-page sessions showed up'));
 assert.ok(!source.includes('showing marketing’s measurable role in campaign attention'));
});
test('lead-only wrap-up creative cards use lead outcomes instead of purchase counts',()=>{
 assert.ok(source.includes("mode={data.paidOverview.hasLeadCampaign && !data.paidOverview.hasSalesCampaign ? 'LEAD' : 'ALL'}"));
});
