import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
import type { DurolineLead, DurolinePipelineSnapshot } from './duroline-pipeline-types';
const imported = await tsImport('../components/DurolineExecutiveSummary.tsx', import.meta.url);
const Summary = imported.default.default ?? imported.default;
const lead = (id: string, answer: string): DurolineLead => ({id,name:'Synthetic',contactId:null,stage:'Lead',status:'open',createdAt:'2026-12-01T12:00:00Z',updatedAt:null,quality:false,mmcDealIds:[],matchStatus:'unmatched',industryEvidenceAvailable:true,industryFields:[{field:'company',value:'HVAC'}],annualLineSetEvidenceAvailable:true,annualLineSetPurchases:answer});
const snapshot: DurolinePipelineSnapshot = {schemaVersion:1,capturedAt:'2026-12-16T11:30:00Z',ghlLocationId:'synthetic',ghlPipelineId:'synthetic',mmcOrganizationId:1,mmcFunnelId:1,leads:[lead('synthetic-private-id-a','Less than 50'),lead('synthetic-private-id-b','50-150'),lead('synthetic-private-id-c','150+')],deals:[],qualityStages:[],stageDefinitions:[],warnings:[],entryStage:null};
const render = (data=snapshot,evaluatedAt='2026-12-16T12:00:00Z')=>renderToStaticMarkup(createElement(Summary,{snapshot:data,capturedAt:data.capturedAt,evaluatedAt}));
test('executive presentation contains only five ordered scorecards and a zero-filled daily series, with insights first',()=>{
 const html=render();assert.equal((html.match(/data-executive-metric=/g)||[]).length,5);
 const kinds=[...html.matchAll(/data-executive-metric="([^"]+)"/g)].map(x=>x[1]);assert.deepEqual(kinds,['leads','mql','under50','50to150','150plus']);
 assert.ok(html.indexOf('data-executive-insights')<html.indexOf('data-executive-scorecards'));
 assert.ok(html.indexOf('data-executive-scorecards')<html.indexOf('id="daily-leads-title"'));
 assert.match(html,/data-daily-points="90"/);assert.match(html,/data-daily-total="3"/);
 for(const text of ['respondents','MQL fit','No currently won MMC deal has a verified match','not proof that no sales occurred','not confirmed purchase intent'])assert.ok(html.includes(text),text);
 for(const text of ['<table','type="date"','All lead detail','Who are these leads?','Earlier 30-day window','synthetic-private-id-a'])assert.ok(!html.includes(text),text);
});
test('empty/no-answer and invalid-clock presentation uses N/A, not fabricated percentages; stale data stays visible',()=>{
 const empty=render({...snapshot,leads:[]});assert.ok(empty.includes('N/A'));assert.ok(!/NaN|Infinity/.test(empty));assert.ok(empty.includes('No leads are recorded'));
 const invalid=render(snapshot,'invalid');assert.ok(invalid.includes('Daily volume unavailable'));assert.ok(invalid.includes('reporting date is unavailable'));
 const stale=render(snapshot,'2026-12-17T12:00:00Z');assert.ok(stale.includes('more than 2 hours old'));
});
