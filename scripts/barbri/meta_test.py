"""Deterministic tests for the actual deployed Code node normalizers (Node.js)."""
import json, subprocess
from pathlib import Path
WORKFLOW=Path(__file__).with_name('meta-workflow.json')
def test():
    w=json.loads(WORKFLOW.read_text())
    source={n['name']:n['parameters']['jsCode'] for n in w['nodes'] if n['type'].endswith('code')}
    js='const assert=require("node:assert/strict");\nconst code='+json.dumps(source)+';\n'+r'''
const actions=[{action_type:'purchase',value:'999'},{action_type:'omni_purchase',value:'888'},{action_type:'offsite_conversion.fb_pixel_purchase',value:'2'},{action_type:'lead',value:'999'},{action_type:'offsite_conversion.fb_pixel_lead',value:'777'},{action_type:'onsite_conversion.lead_grouped',value:'5'}];
const values=[{action_type:'purchase',value:'999999'},{action_type:'offsite_conversion.fb_pixel_purchase',value:'40'}];
const input=[{json:{data:[{campaign_id:'1',campaign_name:'Advanced Paralegal Course',date_start:'2026-12-17',account_id:'368377843842670',actions,action_values:values,spend:'1.23',impressions:'100',clicks:'2'},{campaign_id:'2',campaign_name:'Paralegal Course',date_start:'2026-12-17',account_id:'368377843842670'},{campaign_id:'3',campaign_name:'Legal Nurse',date_start:'2026-12-17',account_id:'368377843842670'},{campaign_id:'4',campaign_name:'Other Program',date_start:'2026-12-17',account_id:'368377843842670'}]}}];
const $=name=>({first:()=>({json:name==='Resolve CLS exact events'?{events:{'1':'onsite_conversion.lead_grouped'}}:{currency:'USD',timezone_name:'America/Chicago'}})});
let rows=new Function('$input','$',code['cls normalize'])({all:()=>input},$)[0].json.rows;
assert.equal(rows.length,4);assert.equal(rows[0].purchases,2);assert.equal(rows[0].purchase_value,40);assert.equal(rows[0].leads,5);assert.equal(rows[0].conversions,5);assert.equal(rows[0].spend,1.23);
assert.deepEqual(rows.map(x=>x.product),['Advanced Paralegal','Paralegal','Legal Nurse','Other']);assert.equal(rows[1].leads,null);assert.equal(rows[1].purchases,0);
const duplicate=[...input,{json:{data:[input[0].json.data[0]]}}];
assert.throws(()=>new Function('$input','$',code['cls normalize'])({all:()=>duplicate},$),/Duplicate/);
assert.throws(()=>new Function('$input','$',code['cls normalize'])({all:()=>[{json:{error:'bad'}}]},$),/Malformed/);
const resolve=new Function('$input',code['Resolve CLS exact events']);
const adsets=[{campaign_id:'1',effective_status:'ACTIVE',optimization_goal:'LEAD_GENERATION',promoted_object:{page_id:'p'}},{campaign_id:'1',effective_status:'PAUSED',optimization_goal:'OFFSITE_CONVERSIONS',promoted_object:{custom_event_type:'LEAD'}},{campaign_id:'2',effective_status:'PAUSED',updated_time:'2026-12-01',promoted_object:{custom_event_type:'LEAD',custom_conversion_id:'c'}},{campaign_id:'2',effective_status:'PAUSED',updated_time:'2026-11-01',promoted_object:{custom_event_type:'LEAD'}}];
assert.deepEqual(resolve({all:()=>[{json:{data:adsets}}]})[0].json.events,{'1':'onsite_conversion.lead_grouped','2':'offsite_conversion.custom.c'});
assert.throws(()=>resolve({all:()=>[{json:{data:[adsets[0],{...adsets[1],effective_status:'ACTIVE'}]}}]}),/Conflicting/);
console.log(JSON.stringify({passed:13,tests:['purchase alias exclusion','purchase action_values alias exclusion','single native lead event','campaign lead/purchase conversion selection','decimal spend','all input rows retained','classifier precedence','nonlead null','absent exact purchase zero','source duplicates rejected','malformed response rejected','active/latest adset selection','conflicting lead events fail closed']}));
'''
    result=subprocess.run(['node','-e',js],capture_output=True,text=True,check=True)
    print(result.stdout.strip())
def revision_test():
    from meta_build import build_nodes
    nodes,_=build_nodes()
    source={n['name']:n['parameters']['jsCode'] for n in nodes if n['type'].endswith('code')}
    deployed={n['name']:n['parameters']['jsCode'] for n in json.loads(WORKFLOW.read_text())['nodes'] if n['type'].endswith('code')}
    for name in ['cls normalize','barreview normalize']:
        assert source[name]==deployed[name],f'Deployed artifact drift: {name}'
    js='const assert=require("node:assert/strict"); const code='+json.dumps(source)+';'+r'''
const actions=[{action_type:'onsite_conversion.lead_grouped',value:'5'},{action_type:'offsite_conversion.fb_pixel_lead',value:'3'},{action_type:'lead',value:'888'},{action_type:'onsite_conversion.lead',value:'999'}];
const row={campaign_id:'23851249219100447',campaign_name:'cls-us-all-meta-paralegal-fullfunnel-leads',date_start:'2026-12-17',actions};
const run=(event, r=row, brand='cls')=>new Function('$input','$',code[brand+' normalize'])({all:()=>[{json:{data:[r]}}]},name=>({first:()=>({json:name==='Resolve CLS exact events'?{events:{[r.campaign_id]:event}}:{currency:'USD',timezone_name:'America/Chicago'}})}))[0].json.rows[0];
assert.equal(run('onsite_conversion.lead_grouped').leads,8,'CLS Paralegal adds distinct website leads, never aliases');
assert.equal(run('onsite_conversion.lead_grouped').conversions,8);
assert.equal(run('offsite_conversion.fb_pixel_lead').leads,3,'configured website key must not double count');
assert.equal(run('onsite_conversion.lead_grouped',{...row,campaign_id:'advanced',campaign_name:'Advanced Paralegal'}).leads,5,'Advanced unchanged');
assert.equal(run(null).leads,null,'unknown event remains unknown');
console.log('CLS bounded correction: 5 assertions passed');
const ft={...row,campaign_id:'6989147227849',campaign_name:'FT_Leads',actions:[...actions,{action_type:'offsite_conversion.fb_pixel_purchase',value:'2'}],action_values:[{action_type:'offsite_conversion.fb_pixel_purchase',value:'40'}]};
const f=run(null,ft,'barreview');
assert.equal(f.leads,8,'FT exact form + website, excluding aliases');
assert.equal(f.purchases,2);assert.equal(f.purchase_value,40);assert.equal(f.conversion_value,40);assert.equal(f.conversions,2,'FT existing purchase conversion semantics preserved');
assert.equal(run(null,{...ft,campaign_id:'other'},'barreview').leads,null,'other BarReview leads stay null');
assert.equal(run(null,{...ft,actions:[]},'barreview').leads,0,'known FT exact events absent means observed zero');
console.log('FT targeted correction: 7 assertions passed');
'''
    result=subprocess.run(['node','-e',js],capture_output=True,text=True)
    if result.returncode:raise AssertionError(result.stderr)
    print(result.stdout.strip())

if __name__=='__main__':test();revision_test()
