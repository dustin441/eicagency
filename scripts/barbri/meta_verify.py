"""Live provider-to-warehouse verification using managed n8n credentials."""
from meta_build import *
from decimal import Decimal
import datetime
from zoneinfo import ZoneInfo

METRICS=['spend','impressions','clicks','purchases','purchase_value','leads','checkouts','conversion_value','conversions']
def rows(ex,name):
    groups=output(ex,name)
    return [r for group in groups for r in group.get('rows',[])]
def canon(r):
    return {k:(None if v is None else Decimal(str(v))) if k in METRICS else v for k,v in r.items() if k!='updated_at'}
def totals(rs):
    return {k:str(sum((Decimal(str(r[k])) for r in rs if r.get(k) is not None),Decimal(0))) for k in METRICS}
def main():
    result=json.loads((OUT/'meta-result.json').read_text())
    nodes,con=build_nodes(7)
    nodes=[n for n in nodes if not n['type'].endswith('scheduleTrigger')];con.pop('Every 3 hours')
    for b in BRANDS:
        old=next(n for n in nodes if n['name']==b+' upsert')
        old['name']=b+' database'
        old['parameters']={'operation':'executeQuery','query':f"SELECT COALESCE(jsonb_agg(t ORDER BY date,campaign_id),'[]'::jsonb) AS rows FROM public.barbri_{b}_meta t WHERE date >= $1::date AND date <= $2::date;",'options':{'queryReplacement':'={{ [$now.setZone($("'+b+' account").first().json.timezone_name).minus({days:7}).toFormat("yyyy-MM-dd"),$now.setZone($("'+b+' account").first().json.timezone_name).minus({days:1}).toFormat("yyyy-MM-dd")] }}'}}
        con[b+' normalize']['main'][0][0]['node']=old['name']
    # One input per account, even if the preceding branch emits multiple provider pages.
    start=node('Start all brands','code',{'jsCode':'return [{json:{}}];'});nodes.insert(0,start)
    for b in BRANDS:edge(con,start['name'],b+' account')
    wid,ex=run_temp('seven completed days reconciliation',nodes,con,start['name'])
    reconciliation={'execution':summary(ex),'temporary_workflow_id':wid,'temporary_workflow_deleted':True,'brands':{}}
    if ex['status']!='success':
        result['reconciliation']=reconciliation;(OUT/'meta-result.json').write_text(json.dumps(result,indent=2));raise RuntimeError('Reconciliation source failed')
    now=datetime.datetime.now(datetime.timezone.utc)
    for b in BRANDS:
        src=rows(ex,b+' normalize');db=rows(ex,b+' database');a={ (r['campaign_id'],r['date']):canon(r) for r in src };d={(r['campaign_id'],r['date']):canon(r) for r in db}
        missing=sorted(a.keys()-d.keys());extra=sorted(d.keys()-a.keys());mismatch=[]
        for key in a.keys()&d.keys():
            diffs={k:{'platform':str(a[key].get(k)),'supabase':str(d[key].get(k))} for k in a[key].keys()|d[key].keys() if a[key].get(k)!=d[key].get(k)}
            if diffs:mismatch.append({'key':key,'fields':diffs})
        tz=output(ex,b+' account')[0]['timezone_name'];zone=datetime.timezone(datetime.timedelta(hours=-5)) if tz=='EST' else ZoneInfo(tz);today=now.astimezone(zone).date()
        reconciliation['brands'][b]={'since':str(today-datetime.timedelta(days=7)),'until':str(today-datetime.timedelta(days=1)),'timezone':tz,'platform_rows':len(src),'supabase_rows':len(db),'platform_totals':totals(src),'supabase_totals':totals(db),'missing':missing,'extra':extra,'mismatches':mismatch,'exact_match':not(missing or extra or mismatch)}
    result['reconciliation']=reconciliation
    result['cls_event_configuration']=output(ex,'Resolve CLS exact events')
    # Independent PG marker + security + coverage; never extracts database credentials.
    security="""SELECT c.relname, c.relrowsecurity, (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid) AS policies, has_table_privilege('anon',c.oid,'SELECT') AS anon_select, has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_select, has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE') AS service_role_access FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('barbri_barreview_meta','barbri_pe_meta','barbri_cls_meta','barbri_powerscore_meta','barbri_adaptibar_meta') ORDER BY c.relname"""
    query="SELECT jsonb_agg(s) AS security FROM ("+security+") s;"
    for b in list(BRANDS)+['adaptibar']:
        query+=f" SELECT '{b}' AS brand,count(*) AS rows,min(date) AS min_date,max(date) AS max_date,sum(spend) AS spend,sum(impressions) AS impressions,sum(clicks) AS clicks,count(*)-count(DISTINCT (campaign_id,date)) AS duplicates FROM public.barbri_{b}_meta;"
    n=node('Security and coverage','postgres',{'operation':'executeQuery','query':query,'options':{}},PG)
    swid,se=run_temp('security coverage',[n],{},n['name'])
    result['warehouse_verification']={'execution':summary(se),'results':output(se,n['name']),'temporary_workflow_deleted':True}
    result['tablecounts']={r['brand']:int(r['rows']) for r in output(se,n['name']) if 'brand'in r}
    result['checked_at']=now.isoformat();result['errors']=[]
    result['verification_notes']=['Read-only MCP failed certificate-chain validation; live security/count readback used the authorized managed EIC Postgres credential instead.']
    (OUT/'meta-result.json').write_text(json.dumps(result,indent=2))
    print(json.dumps({'reconciliation':reconciliation,'warehouse_verification':result['warehouse_verification']},indent=2))
    assert all(x['exact_match'] for x in reconciliation['brands'].values()),'Reconciliation discrepancy'
if __name__=='__main__':main()
