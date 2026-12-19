"""Deploy BARBRI LinkedIn via managed credentials; never reads credential secrets.
Run from repository root: python3 scripts/barbri/optional-deploy.py
"""
import os,json,time,uuid,urllib.request,urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
BASE=os.environ['N8N_BASE_URL'].rstrip('/').removesuffix('/api/v1')
PROJECT='BfxBOtXhPSNLHItt'
LI={'oAuth2Api':{'id':'iYDLSjQu1t96we4c','name':'LI Ads Puller - V2'}}
PG={'postgres':{'id':'rKcovog2xFgGE2Cm','name':'EIC Team Supabase Postgres 2026-08'}}
ACCOUNTS={'barreview':'515630511','pe':'511378312','cls':'506550385'}
EVIDENCE=Path('/opt/data/tmp/barbri-build/optional-result.json')
def api(path,method='GET',data=None):
 req=urllib.request.Request(BASE+'/api/v1/'+path,data=json.dumps(data).encode() if data is not None else None,method=method,headers={'X-N8N-API-KEY':os.environ['N8N_API_KEY'],'Content-Type':'application/json'})
 try:
  with urllib.request.urlopen(req,timeout=90) as r:
   text=r.read();return json.loads(text) if text else {}
 except urllib.error.HTTPError as e:
  raise RuntimeError(f'n8n {method} {path}: HTTP {e.code}') from None

def node(name,kind,params,creds=None):
 n={'id':str(uuid.uuid4()),'name':name,'type':'n8n-nodes-base.'+kind,'typeVersion':{'httpRequest':4.2,'postgres':2.6,'code':2,'webhook':2,'scheduleTrigger':1.2}[kind],'position':[0,0],'parameters':params}
 if creds:n['credentials']=creds
 return n

def http(name,url,paginate=False):
 p={'method':'GET','url':url,'authentication':'genericCredentialType','genericAuthType':'oAuth2Api','sendHeaders':True,'headerParameters':{'parameters':[{'name':'Linkedin-Version','value':'202601'},{'name':'X-Restli-Protocol-Version','value':'2.0.0'}]},'options':{'timeout':90000}}
 if paginate:p['options']['pagination']={'pagination':{'paginationMode':'updateAParameterInEachRequest','parameters':{'parameters':[{'type':'qs','name':'start','value':'={{ $pageCount * 1000 }}'}]},'paginationCompleteWhen':'other','completeExpression':'={{ $response.body.elements.length < 1000 }}','requestInterval':250}}
 return node(name,'httpRequest',p,LI)

def chain(nodes):return {a['name']:{'main':[[{'node':b['name'],'type':'main','index':0}]]} for a,b in zip(nodes,nodes[1:])}

def create(name,nodes):
 w=api('workflows','POST',{'name':name,'projectId':PROJECT,'nodes':nodes,'connections':chain(nodes),'settings':{'executionOrder':'v1','timezone':'UTC','executionTimeout':1800}})
 wid=w['id'];r=api('workflows/'+wid)
 if not any(s['projectId']==PROJECT and s['role']=='workflow:owner' for s in r.get('shared',[])):raise RuntimeError('Workflow outside EIC team: '+wid)
 return wid

def cleanup(wid):
 api('workflows/'+wid+'/deactivate','POST',{})
 for i in range(5):
  try:api('workflows/'+wid,'DELETE');break
  except RuntimeError:time.sleep(i+1)
 try:api('workflows/'+wid)
 except RuntimeError as e:
  if 'HTTP 404' in str(e):return 404
  raise
 raise RuntimeError('Cleanup missing 404 '+wid)

def output(ex,name):return [i['json'] for run in ex.get('data',{}).get('resultData',{}).get('runData',{}).get(name,[]) for branch in run.get('data',{}).get('main',[]) for i in branch]

def temp(label,nodes):
 path='barbri-optional-'+uuid.uuid4().hex
 hook=node('Controlled read-only trigger','webhook',{'httpMethod':'GET','path':path,'responseMode':'onReceived'});hook['webhookId']=uuid.uuid4().hex
 wid=create('TEMP BARBRI Optional '+label,[hook]+nodes)
 receipt={'workflow_id':wid}
 try:
  api('workflows/'+wid+'/activate','POST',{});assert api('workflows/'+wid)['active']
  for i in range(4):
   time.sleep(2)
   try:
    with urllib.request.urlopen(BASE+'/webhook/'+path,timeout=30) as r:r.read()
    break
   except urllib.error.HTTPError as e:
    if e.code!=404:raise
  for _ in range(180):
   records=api('executions?workflowId='+wid+'&limit=5')['data']+api('executions?workflowId='+wid+'&status=running&limit=5')['data']
   if records:
    ex=api('executions/'+str(records[0]['id'])+'?includeData=true')
    if ex['status'] not in ['new','running','waiting']:
     receipt.update({'execution_id':ex['id'],'status':ex['status']})
     if ex['status']!='success':
      receipt['errors']=[{'node':n,'message':run['error'].get('message')} for n,runs in ex.get('data',{}).get('resultData',{}).get('runData',{}).items() for run in runs if run.get('error')]
      receipt['analytics_shapes']={b:[{'keys':list(x),'sample_sparse':next((a for a in x.get('elements',[]) if any(a.get(k) is None for k in ['costInLocalCurrency','impressions','clicks'])),None)} for x in output(ex,b+' analytics')] for b in ACCOUNTS}
      raise RuntimeError(json.dumps(receipt))
     return ex,receipt
   time.sleep(2)
  raise RuntimeError('Execution timeout '+wid)
 finally:
  receipt['cleanup_readback_status']=cleanup(wid)
  Path('/opt/data/tmp/barbri-build/optional-last-receipt.json').write_text(json.dumps(receipt,indent=2))

def collector():
 normalize=(ROOT/'scripts/barbri/optional-normalize.cjs').read_text().split("if(typeof module")[0]
 nodes=[]
 for brand,account in ACCOUNTS.items():
  meta=brand+' metadata';campaigns=brand+' campaigns';analytics=brand+' analytics';norm=brand+' normalize';persist=brand+' persist';verify=brand+' verify'
  nodes.append(http(meta,'https://api.linkedin.com/rest/adAccounts/'+account))
  nodes.append(http(campaigns,'https://api.linkedin.com/rest/adAccounts/'+account+'/adCampaigns?q=search&count=1000',True))
  url="={{ 'https://api.linkedin.com/rest/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=DAILY&accounts=List(urn%3Ali%3AsponsoredAccount%3A"+account+")&dateRange=(start:(year:'+$now.setZone('UTC').minus({days:90}).year+',month:'+$now.setZone('UTC').minus({days:90}).month+',day:'+$now.setZone('UTC').minus({days:90}).day+'),end:(year:'+$now.setZone('UTC').minus({days:1}).year+',month:'+$now.setZone('UTC').minus({days:1}).month+',day:'+$now.setZone('UTC').minus({days:1}).day+'))&fields=dateRange,pivotValues,costInLocalCurrency,impressions,clicks,externalWebsiteConversions,conversionValueInLocalCurrency,oneClickLeads&count=15000' }}"
  nodes.append(http(analytics,url))
  js=normalize+f"\nconst brand='{brand}';const account=$('{meta}').first().json;const campaigns=$('{campaigns}').all().flatMap(x=>x.json.elements);const analytics=$input.all().flatMap(x=>{{if(!Array.isArray(x.json.elements))throw Error('Invalid analytics response');return x.json.elements}});const rows=normalize({{account,brand,campaigns,analytics}});return [{{json:{{brand,start:$now.setZone('UTC').minus({{days:90}}).toISODate(),end:$now.setZone('UTC').minus({{days:1}}).toISODate(),rows,source:{{rows:rows.length,spend:rows.reduce((s,r)=>s+r.spend,0),impressions:rows.reduce((s,r)=>s+r.impressions,0),clicks:rows.reduce((s,r)=>s+r.clicks,0)}}}}}}];"
  nodes.append(node(norm,'code',{'jsCode':js}))
  nodes.append(node(persist,'postgres',{'operation':'executeQuery','query':'SELECT public.barbri_optional_replace_linkedin($1::jsonb) AS result','options':{'queryReplacement':'={{ [JSON.stringify($json)] }}'}},PG))
  js=f"const source=$('{norm}').first().json.source;const stored=$input.first().json.result;for(const k of ['rows','spend','impressions','clicks']){{if(Math.abs(Number(source[k])-Number(stored[k]))>0.000001)throw Error('Official API/warehouse mismatch: '+k)}}return [{{json:{{source,stored,reconciled:true}}}}];"
  nodes.append(node(verify,'code',{'jsCode':js}))
 return nodes

if __name__=='__main__':
 d=json.loads(EVIDENCE.read_text())
 if d.get('linkedin',{}).get('workflow_id'):
  raise RuntimeError('Existing collector recorded; refusing duplicate deployment. Inspect/update the recorded workflow explicitly.')
 d['status']='linkedin_implementation_in_progress';EVIDENCE.write_text(json.dumps(d,indent=2))
 try:
  ex,ddl=temp('schema',[node('Create verified provider tables','postgres',{'operation':'executeQuery','query':(ROOT/'supabase/barbri-optional-linkedin.sql').read_text(),'options':{}},PG)])
  receipts=[]
  for i in range(2):
   ex,receipt=temp('LinkedIn reconciliation '+str(i+1),collector())
   receipt['brands']={b:output(ex,b+' verify') for b in ACCOUNTS};receipts.append(receipt)
   d['linkedin']['collector_runs']=receipts;EVIDENCE.write_text(json.dumps(d,indent=2))
  trigger=node('Every 3 hours UTC','scheduleTrigger',{'rule':{'interval':[{'field':'cronExpression','expression':'0 0 */3 * * *'}]}})
  wid=create('BARBRI LinkedIn | Bar Review + PE + CLS | 3h | 90d',[trigger]+collector());api('workflows/'+wid+'/activate','POST',{});w=api('workflows/'+wid)
  assert w['active'] and not any(n['type'].endswith('.webhook') for n in w['nodes'])
  assert all(n['parameters'].get('method')=='GET' for n in w['nodes'] if n['type'].endswith('.httpRequest'))
  d['linkedin'].update({'status':'connected','pipeline_operational':True,'workflow_id':wid,'workflow_url':BASE+'/workflow/'+wid,'active':w['active'],'schedule':trigger['parameters'],'timezone':'UTC','tables':['barbri_'+b+'_linkedin' for b in ACCOUNTS],'schema_receipt':ddl,'purchase_fields':'null: no verified purchase-rule mapping','lead_semantics':'LinkedIn oneClickLeads only; website conversions separate','conversion_value_semantics':'conversionValueInLocalCurrency; not purchase revenue'})
  d['status']='complete';EVIDENCE.write_text(json.dumps(d,indent=2));print(json.dumps(d['linkedin'],indent=2))
 except Exception as e:
  d['status']='linkedin_implementation_blocked';d['linkedin']['implementation_error']=str(e);EVIDENCE.write_text(json.dumps(d,indent=2));raise
