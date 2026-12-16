import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDurolineExecutiveSummary } from './duroline-executive-summary.ts';
import type { DurolineLead, DurolineDeal, DurolinePipelineSnapshot } from './duroline-pipeline-types';
const lead = (id: string, createdAt: string | null, extra: Partial<DurolineLead> = {}): DurolineLead => ({
  id, createdAt, name: 'Synthetic', contactId: null, stage: 'Lead', status: 'open', updatedAt: null,
  quality: false, mmcDealIds: [], matchStatus: 'unmatched', ...extra,
});
const snapshot = (leads: DurolineLead[], deals: DurolineDeal[] = []): DurolinePipelineSnapshot => ({
  schemaVersion: 1, capturedAt: '2026-12-16T12:00:00Z', ghlLocationId: 'synthetic', ghlPipelineId: 'synthetic',
  mmcOrganizationId: 1, mmcFunnelId: 1, leads, deals, qualityStages: [], stageDefinitions: [], warnings: [], entryStage: null,
});
test('90 daily buckets retain zeros and include only exact UTC bounds through evaluated instant', () => {
  const s = snapshot([lead('first','2026-09-18T00:00:00Z'),lead('old','2026-09-17T23:59:59Z'),lead('now','2026-12-16T12:00:00Z'),lead('future','2026-12-16T12:00:01Z'),lead('tomorrow','2026-12-17T00:00:00Z'),lead('bad','invalid'),lead('missing',null)]);
  const r = buildDurolineExecutiveSummary(s,'2026-12-16T12:00:00Z');
  assert.equal(r.days.length,90); assert.equal(r.start,'2026-09-18');assert.equal(r.end,'2026-12-16');
  assert.equal(r.totalLeads,2);assert.equal(r.days[0].leads,1);assert.equal(r.days[89].leads,1);assert.equal(r.activeDays,2);
  assert.equal(r.days.reduce((s,d)=>s+d.leads,0),r.totalLeads);assert.equal(r.days.filter(d=>d.leads===0).length,88);
});
test('calendar buckets cross leap day and invalid evaluation produces honest unavailable metrics', () => {
  const s=snapshot([lead('leap','2024-02-29T12:00:00Z')]);
  assert.equal(buildDurolineExecutiveSummary(s,'2024-03-01T12:00:00Z').days.find(d=>d.date==='2024-02-29')?.leads,1);
  const r=buildDurolineExecutiveSummary(s,'invalid');assert.equal(r.valid,false);assert.equal(r.days.length,0);assert.equal(r.mqlPercentage,null);assert.equal(r.purchase.under50,null);
});
test('MQL fit reuses broad direct plus adjacent evidence, including reviewed companies but not possible signals', () => {
  const field = (id:string,value:string,extra:Record<string,unknown>={})=>lead(id,'2026-12-01T12:00:00Z',{industryEvidenceAvailable:true,industryFields:[{field:'company',value}],...extra});
  const s=snapshot([field('hvac','HVAC'),field('adjacent','Plumbing'),field('reviewed','Synthetic',{reviewedBusinessEvidence:{category:'direct',description:'Reviewed synthetic business',sourceUrl:'https://example.com'}}),field('possible','Air Services')]);
  const r=buildDurolineExecutiveSummary(s,'2026-12-16T12:00:00Z');assert.equal(r.mqlCount,3);assert.equal(r.mqlPercentage,75);assert.equal(r.totalLeads,4);
});
test('purchase percentages use recognized respondents, not all opportunities, and retain source options', () => {
  const answer=(id:string,value:string|null,available=true)=>lead(id,'2026-12-01T12:00:00Z',{annualLineSetEvidenceAvailable:available,annualLineSetPurchases:value});
  const r=buildDurolineExecutiveSummary(snapshot([answer('a','Less than 50'),answer('b','50-150'),answer('c','150+'),answer('empty',null),answer('unavailable','150+',false),answer('unknown','50ish')]),'2026-12-16T12:00:00Z');
  assert.equal(r.totalLeads,6);assert.equal(r.purchase.respondents,3);for(const value of [r.purchase.under50,r.purchase.from50to150,r.purchase.over150])assert.ok(value !== null && Math.abs(value - 100/3) < 1e-10);
  assert.equal(r.purchase.missing,1);assert.equal(r.purchase.unavailable,1);assert.equal(r.purchase.unrecognized,1);assert.equal(r.purchase.fiftyPlusCount,2);
  const empty=buildDurolineExecutiveSummary(snapshot([]),'2026-12-16T12:00:00Z');assert.equal(empty.purchase.under50,null);assert.equal(empty.mqlPercentage,null);assert.equal(empty.days.length,90);
});
test('won evidence counts distinct confirmed cohort matches, excluding ambiguous and unmatched source deals', () => {
  const deal=(id:number,matchStatus:DurolineDeal['matchStatus']):DurolineDeal=>({id,name:'Synthetic',stage:'Won',stageId:1,stageType:'won',hiddenStage:false,owner:null,amount:null,createdAt:null,updatedAt:null,daysInStage:null,lastActivityAt:null,highlevelOpportunityId:null,highlevelContactId:null,matchStatus,salesState:'won'});
  const r=buildDurolineExecutiveSummary(snapshot([lead('a','2026-12-01T12:00:00Z',{matchStatus:'matched',mmcDealIds:[1,1,2]}),lead('b','2026-12-01T12:00:00Z',{matchStatus:'matched',mmcDealIds:[1]}),lead('c','2026-12-01T12:00:00Z',{matchStatus:'ambiguous',mmcDealIds:[3]})],[deal(1,'matched'),deal(2,'ambiguous'),deal(3,'matched'),deal(4,'unmatched')]),'2026-12-16T12:00:00Z');
  assert.equal(r.matchedWonDeals,1);assert.equal(r.matchedLeadCount,2);
});
