"""Exercise the 90-day managed collector twice and verify stable business data."""
from meta_build import *
import re

def snapshot():
    q=' UNION ALL '.join(f"SELECT '{b}' AS brand,count(*) AS rows,md5(COALESCE(string_agg((to_jsonb(t)-'updated_at')::text,E'\\n' ORDER BY date,campaign_id),'')) AS business_hash FROM public.barbri_{b}_meta t" for b in list(BRANDS)+['adaptibar'])
    n=node('Business snapshot','postgres',{'operation':'executeQuery','query':q,'options':{}},PG)
    wid,ex=run_temp('business snapshot',[n],{},n['name'])
    assert ex['status']=='success',summary(ex)
    return {'execution':summary(ex),'tables':output(ex,n['name'])}

def main():
    evidence=json.loads((OUT/'meta-result.json').read_text());wid=evidence['workflow_id'];live=api('workflows/'+wid)
    assert live['active'] and any(s['projectId']==PROJECT for s in live['shared'])
    nodes=[n for n in live['nodes'] if not n['type'].endswith('scheduleTrigger')]
    con={k:v for k,v in live['connections'].items() if k!='Every 3 hours'}
    start=node('Idempotency trigger','code',{'jsCode':'return [{json:{}}];'});nodes.insert(0,start)
    for b in BRANDS:edge(con,start['name'],b+' account')
    before=snapshot();twid,ex=run_temp('90 day idempotency',nodes,con,start['name']);after=snapshot()
    a=sorted(before['tables'],key=lambda x:x['brand']);b=sorted(after['tables'],key=lambda x:x['brand'])
    evidence['idempotency']={'before':before,'after':after,'execution':summary(ex),'equal':a==b,'temporary_workflow_id':twid,'temporary_workflow_deleted':True,'upserts':{b:output(ex,b+' upsert') for b in BRANDS}}
    # Structural boundary verification against the actual published collector.
    live=api('workflows/'+wid)
    evidence['workflow_url']=BASE+'/workflow/'+wid
    evidence['source_boundary']={'source_methods':[n['parameters'].get('method','GET') for n in live['nodes'] if n['type'].endswith('httpRequest')],'managed_meta_credential_ids':sorted({c['id'] for n in live['nodes'] if n['type'].endswith('httpRequest') for c in n.get('credentials',{}).values()}),'postgres_credential_ids':sorted({c['id'] for n in live['nodes'] if n['type'].endswith('postgres') for c in n.get('credentials',{}).values()}),'has_webhook':any(n['type'].endswith('webhook') for n in live['nodes']),'active':live['active'],'version_id':live.get('versionId'),'active_version_id':live.get('activeVersionId')}
    params=json.dumps([n['parameters'] for n in live['nodes']])
    secret_values=[v for k,v in os.environ.items() if any(s in k for s in ['ACCESS_TOKEN','SERVICE_ROLE_KEY','N8N_API_KEY','SUPABASE_SECRET']) and len(v)>15]
    evidence['source_boundary']['inline_secret_scan_passed']=not any(v in params for v in secret_values) and not bool(re.search(r'EA[A-Za-z0-9]{70,}|eyJ[A-Za-z0-9_-]{20,}\.',params))
    (OUT/'meta-result.json').write_text(json.dumps(evidence,indent=2))
    print(json.dumps({'idempotency':evidence['idempotency'],'source_boundary':evidence['source_boundary']},indent=2))
    assert ex['status']=='success' and a==b
    assert evidence['source_boundary']['inline_secret_scan_passed']
if __name__=='__main__':main()
