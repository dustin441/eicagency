"""Create BARBRI Meta scheduled collector with managed n8n credentials only."""
from meta_deploy import *
ROOT=Path(__file__).resolve().parents[2]
OUT=Path('/opt/data/tmp/barbri-build')
FIELDS='date_start,campaign_id,campaign_name,account_id,spend,impressions,clicks,actions,action_values'
PG_COLUMNS='date,campaign_id,campaign_name,account_id,currency,timezone,spend,impressions,clicks,purchases,purchase_value,leads,checkouts,conversion_value,conversions,product,updated_at'

def upsert_sql(brand):
    table='public.barbri_'+brand+'_meta'
    cols=PG_COLUMNS.split(',')
    return f"WITH written AS (INSERT INTO {table} ({PG_COLUMNS}) SELECT {PG_COLUMNS} FROM jsonb_populate_recordset(null::{table}, $1::jsonb) ON CONFLICT (campaign_id,date) DO UPDATE SET "+','.join(c+'=EXCLUDED.'+c for c in cols if c not in ('date','campaign_id'))+' RETURNING campaign_id,date) SELECT count(*)::int AS upserted FROM written;'

def build_nodes(days=90):
    nodes=[];con={}
    schedule=node('Every 3 hours','scheduleTrigger',{'rule':{'interval':[{'field':'cronExpression','expression':'0 0 */3 * * *'}]}})
    nodes.append(schedule)
    for b,a in BRANDS.items():
        meta=http(b+' account','https://graph.facebook.com/v25.0/act_'+a,{'fields':'id,name,currency,timezone_name'})
        nodes.append(meta);edge(con,schedule['name'],meta['name']);prev=meta['name']
        if b=='cls':
            adsets=http('CLS adset events','https://graph.facebook.com/v25.0/act_'+a+'/adsets',{'fields':'id,campaign_id,effective_status,optimization_goal,promoted_object,destination_type,updated_time','limit':'100'},True)
            nodes.append(adsets);edge(con,prev,adsets['name'])
            resolve=node('Resolve CLS exact events','code',{'jsCode':"""
const sets=$input.all().flatMap(i=>i.json.data||[]);const groups={};
for(const s of sets)(groups[s.campaign_id]??=[]).push(s);
const events={};
for(const [cid,all] of Object.entries(groups)){
 const active=all.filter(s=>s.effective_status==='ACTIVE');
 const chosen=active.length?active:[...all].sort((a,b)=>(b.updated_time||'').localeCompare(a.updated_time||'' )).slice(0,1);
 const keys=chosen.map(s=>{
  const p=s.promoted_object||{};
  if(p.page_id && ['LEAD_GENERATION','QUALITY_LEAD'].includes(s.optimization_goal)) return 'onsite_conversion.lead_grouped';
  if(p.custom_conversion_id && p.custom_event_type==='LEAD') return 'offsite_conversion.custom.'+p.custom_conversion_id;
  if(p.custom_event_type==='LEAD')return 'offsite_conversion.fb_pixel_lead';
  return null;
 });
 const unique=[...new Set(keys)];
 if(unique.length>1)throw new Error('Conflicting active CLS lead events: '+cid);
 events[cid]=unique[0];
}
return [{json:{events,adsets:sets.length}}];
"""});nodes.append(resolve);edge(con,adsets['name'],resolve['name']);prev=resolve['name']
        date_range='={{ JSON.stringify({since: $now.setZone($("'+b+' account").first().json.timezone_name).minus({days:'+str(days)+'}).toFormat("yyyy-MM-dd"),until: $now.setZone($("'+b+' account").first().json.timezone_name).minus({days:1}).toFormat("yyyy-MM-dd")}) }}'
        insights=http(b+' campaign daily','https://graph.facebook.com/v25.0/act_'+a+'/insights',{'fields':FIELDS,'level':'campaign','time_increment':'1','time_range':date_range,'limit':'500','action_report_time':'impression','use_unified_attribution_setting':'true'},True)
        nodes.append(insights);edge(con,prev,insights['name'])
        normalize=node(b+' normalize','code',{'jsCode':f"""
const account=$('{b} account').first().json;
const events={'$("Resolve CLS exact events").first().json.events' if b=='cls' else "{'6989147227849':'onsite_conversion.lead_grouped'}" if b=='barreview' else '{}'};
const pages=$input.all();const raw=pages.flatMap(i=>i.json.data||[]);
if(pages.some(i=>!Array.isArray(i.json.data)))throw new Error('Malformed Meta insights response');
const exact=(arr,key)=>Number((arr||[]).find(v=>v.action_type===key)?.value||0);
const seen=new Set();
const rows=raw.map(r=>{{
 const key=r.campaign_id+'|'+r.date_start;
 if(seen.has(key))throw new Error('Duplicate source campaign/date '+key);seen.add(key);
 const purchase=exact(r.actions,'offsite_conversion.fb_pixel_purchase');
 const revenue=exact(r.action_values,'offsite_conversion.fb_pixel_purchase');
 const leadKey=events[r.campaign_id]||null;
 const leadKeys=leadKey?[...new Set([leadKey,...((('{b}'==='cls' && r.campaign_id==='23851249219100447') || ('{b}'==='barreview' && r.campaign_id==='6989147227849'))?['offsite_conversion.fb_pixel_lead']:[])])]:[];
 const leads=leadKey?leadKeys.reduce((sum,key)=>sum+exact(r.actions,key),0):null;
 const n=r.campaign_name.toLowerCase().replace(/[-_]+/g,' ');
 const product=n.includes('advanced paralegal')?'Advanced Paralegal':n.includes('paralegal')?'Paralegal':n.includes('legal nurse')?'Legal Nurse':'Other';
 return {{date:r.date_start,campaign_id:r.campaign_id,campaign_name:r.campaign_name,account_id:r.account_id,currency:account.currency,timezone:account.timezone_name,spend:Number(r.spend||0),impressions:Number(r.impressions||0),clicks:Number(r.clicks||0),purchases:purchase,purchase_value:revenue,leads,checkouts:exact(r.actions,'offsite_conversion.fb_pixel_initiate_checkout'),conversion_value:revenue,conversions:{'leadKey?leads:purchase' if b=='cls' else 'purchase'},product,updated_at:new Date().toISOString()}};
}});
return [{{json:{{brand:'{b}',pages:pages.length,source_rows:raw.length,rows}}}}];
"""});nodes.append(normalize);edge(con,insights['name'],normalize['name'])
        write=node(b+' upsert','postgres',{'operation':'executeQuery','query':upsert_sql(b),'options':{'queryReplacement':'={{ [JSON.stringify($json.rows)] }}'}},PG)
        nodes.append(write);edge(con,normalize['name'],write['name'])
    for idx,n in enumerate(nodes):n['position']=[idx%6*260,idx//6*220]
    return nodes,con

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    # This is an installer, not a second recurring writer. Reuse the task receipt.
    receipt=OUT/'meta-result.json'
    if receipt.exists():
        previous=json.loads(receipt.read_text())
        if previous.get('workflow_id'):
            current=api('workflows/'+previous['workflow_id'])
            print(json.dumps({'existing_workflow_id':current['id'],'active':current['active'],'message':'Already installed; use meta_verify.py and meta_idempotency.py for controlled validation.'}))
            return
    ddl=ROOT/'supabase/barbri-meta.sql'
    pg=node('Create Meta tables','postgres',{'operation':'executeQuery','query':ddl.read_text(),'options':{}},PG)
    wid,ex=run_temp('DDL',[pg],{},pg['name'])
    evidence:dict={'ddl':{'workflow_id':wid,'execution':summary(ex),'tables':output(ex,pg['name']),'temporary_workflow_deleted':True}}
    (OUT/'meta-result.json').write_text(json.dumps(evidence,indent=2))
    print(json.dumps(evidence))
    if ex['status']!='success':raise RuntimeError('DDL failed')
    nodes,con=build_nodes()
    # Controlled invocation uses exact graph, then temporary trigger is removed.
    path='barbri-meta-initial-'+str(uuid.uuid4())
    hook=node('Initial backfill trigger','webhook',{'httpMethod':'POST','path':path,'responseMode':'onReceived','options':{}});hook['webhookId']=str(uuid.uuid4());nodes.append(hook)
    for b in BRANDS:edge(con,hook['name'],b+' account')
    wid=create('BARBRI Family - Meta campaign daily to Supabase - 3h',nodes,con)
    evidence.update({'workflow_id':wid,'project_id':PROJECT,'status':'created','warnings':['AdaptiBar act_2183126281912258: NO ACCESS; empty table, not zero performance.','Strafford Webinars Meta account missing; PE includes only act_1221989119242143.']})
    (OUT/'meta-result.json').write_text(json.dumps(evidence,indent=2))
    activate(wid)
    ex=execute(wid,path)
    evidence.update({'backfill_execution':summary(ex),'backfill':{b:{'upsert':output(ex,b+' upsert'),'normalized':[{k:v for k,v in r.items() if k!='rows'} for r in output(ex,b+' normalize')]} for b in BRANDS}})
    (OUT/'meta-result.json').write_text(json.dumps(evidence,indent=2))
    # Persist normalized provider payload only (no HTTP paging URLs).
    (OUT/'meta-backfill-normalized.json').write_text(json.dumps({b:output(ex,b+' normalize') for b in BRANDS}))
    nodes=[n for n in nodes if n['name']!=hook['name']];con.pop(hook['name'])
    api(f'workflows/{wid}/deactivate','POST',{})
    api(f'workflows/{wid}','PUT',{'name':'BARBRI Family - Meta campaign daily to Supabase - 3h','nodes':nodes,'connections':con,'settings':{'executionOrder':'v1','timezone':'America/New_York','saveDataSuccessExecution':'all','saveDataErrorExecution':'all','executionTimeout':3600}})
    if ex['status']=='success':activate(wid)
    live=api(f'workflows/{wid}')
    evidence.update({'active':live['active'],'status':'operational' if ex['status']=='success' else 'backfill_failed','schedule':[n['parameters'] for n in live['nodes'] if n['type'].endswith('scheduleTrigger')],'temporary_trigger_removed':not any(n['type'].endswith('webhook') for n in live['nodes'])})
    (ROOT/'scripts/barbri/meta-workflow.json').write_text(json.dumps({k:live[k] for k in ['name','nodes','connections','settings']},indent=2))
    (OUT/'meta-result.json').write_text(json.dumps(evidence,indent=2))
    print(json.dumps(evidence,indent=2))
if __name__=='__main__':main()
