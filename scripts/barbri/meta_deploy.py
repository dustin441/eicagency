"""BARBRI Meta managed-credential deployment utilities; never exports credential data."""
import os, json, urllib.request, urllib.error, time, uuid
from pathlib import Path
BASE = os.environ['N8N_BASE_URL'].rstrip('/')
PROJECT = 'BfxBOtXhPSNLHItt'
PG = {'postgres': {'id':'rKcovog2xFgGE2Cm','name':'EIC Team Supabase Postgres 2026-08'}}
META = {'httpBearerAuth': {'id':os.environ['META_EIC_N8N_CREDENTIAL_ID'],'name':os.environ.get('META_EIC_N8N_CREDENTIAL_NAME','EIC Facebook Data Puller API Token')}}
BRANDS={'barreview':'108150949382209','pe':'1221989119242143','cls':'368377843842670','powerscore':'494393934484345'}
def api(path,method='GET',data=None):
    req=urllib.request.Request(BASE+'/api/v1/'+path,data=json.dumps(data).encode() if data is not None else None,headers={'X-N8N-API-KEY':os.environ['N8N_API_KEY'],'Content-Type':'application/json'},method=method)
    try:
        with urllib.request.urlopen(req,timeout=180) as r:
            s=r.read(); return json.loads(s) if s else {}
    except urllib.error.HTTPError as e:
        # API errors can contain node parameters; avoid logging full response.
        raw=e.read().decode();
        try: msg=json.loads(raw).get('message','HTTP error')
        except Exception: msg='HTTP error'
        raise RuntimeError(f'n8n {method} {path}: {e.code} {msg}') from None

def node(name,typ,parameters,credentials=None):
    n={'id':str(uuid.uuid4()),'name':name,'type':'n8n-nodes-base.'+typ,'typeVersion':{'httpRequest':4.2,'postgres':2.6,'code':2,'webhook':2,'scheduleTrigger':1.2}.get(typ,1),'position':[0,0],'parameters':parameters}
    if credentials:n['credentials']=credentials
    return n

def http(name,url,qs=None,paginate=False):
    p={'method':'GET','url':url,'authentication':'genericCredentialType','genericAuthType':'httpBearerAuth','sendQuery':bool(qs),'queryParameters':{'parameters':[{'name':k,'value':v} for k,v in (qs or {}).items()]},'options':{'timeout':180000}}
    if paginate:
        # Reconstruct trusted URL from cursor; never persist paging.next (may include token).
        p['options']['pagination']={'pagination':{'paginationMode':'updateAParameterInEachRequest','parameters':{'parameters':[{'type':'qs','name':'after','value':'={{ $response.body.paging?.cursors?.after || "" }}'}]},'paginationCompleteWhen':'other','completeExpression':'={{ !$response.body.paging?.next }}','requestInterval':300}}
    n=node(name,'httpRequest',p,META);n.update({'retryOnFail':True,'maxTries':3,'waitBetweenTries':3000});return n

def edge(con,a,b):con.setdefault(a,{'main':[[]]})['main'][0].append({'node':b,'type':'main','index':0})
def create(name,nodes,connections):
    settings={'executionOrder':'v1','timezone':'America/New_York','saveDataSuccessExecution':'all','saveDataErrorExecution':'all','executionTimeout':3600}
    w=api('workflows','POST',{'name':name,'nodes':[],'connections':{},'settings':settings});wid=w['id']
    api(f'workflows/{wid}/transfer','PUT',{'destinationProjectId':PROJECT})
    api(f'workflows/{wid}','PUT',{'name':name,'nodes':nodes,'connections':connections,'settings':settings})
    return wid

def activate(wid):
    api(f'workflows/{wid}/activate','POST',{})
    w=api(f'workflows/{wid}');assert w['active'];assert any(s['projectId']==PROJECT for s in w['shared'])

def execute(wid,path):
    watermark=api('executions?workflowId='+wid+'&limit=1')['data']; prior=int(watermark[0]['id']) if watermark else 0
    for i in range(8):
        try:
            req=urllib.request.Request(BASE+'/webhook/'+path,data=b'{}',headers={'Content-Type':'application/json'},method='POST')
            with urllib.request.urlopen(req,timeout=30) as r:r.read()
            break
        except urllib.error.HTTPError as e:
            if e.code!=404:raise
            time.sleep(2)
    for _ in range(240):
        rows=api('executions?workflowId='+wid+'&limit=5')['data']
        rows+=api('executions?workflowId='+wid+'&status=running&limit=5')['data']
        hits=[x for x in rows if int(x['id'])>prior]
        if hits:
            ex=api('executions/'+hits[0]['id']+'?includeData=true')
            if ex['status'] not in ('running','new','waiting'):return ex
        time.sleep(3)
    raise RuntimeError('Execution polling timeout '+wid)

def cleanup(wid):
    api(f'workflows/{wid}/deactivate','POST',{})
    for i in range(5):
        try:api(f'workflows/{wid}','DELETE');break
        except RuntimeError:time.sleep(2)
    try:api(f'workflows/{wid}')
    except RuntimeError as e:
        if ': 404 ' in str(e):return
        raise
    raise RuntimeError('Cleanup verification failed '+wid)

def run_temp(name,nodes,connections,start):
    path='barbri-meta-'+str(uuid.uuid4()); hook=node('Controlled trigger','webhook',{'httpMethod':'POST','path':path,'responseMode':'onReceived','options':{}});hook['webhookId']=str(uuid.uuid4())
    nodes=[hook]+nodes;edge(connections,hook['name'],start)
    wid=create('TEMP BARBRI Meta '+name,nodes,connections)
    try:activate(wid);return wid,execute(wid,path)
    finally:cleanup(wid)

def output(ex,name):
    return [i['json'] for run in ex.get('data',{}).get('resultData',{}).get('runData',{}).get(name,[]) for group in run.get('data',{}).get('main',[]) for i in group]

def summary(ex):
    d={'id':ex['id'],'status':ex['status'],'finished':ex.get('finished'),'errors':[]}
    for name,runs in ex.get('data',{}).get('resultData',{}).get('runData',{}).items():
        for run in runs:
            if 'error'in run:d['errors'].append({'node':name,'message':run['error'].get('message')})
    return d

if __name__=='__main__':
    nodes=[http('CLS configured events','https://graph.facebook.com/v25.0/act_368377843842670/adsets',{'fields':'id,name,campaign_id,effective_status,optimization_goal,promoted_object,destination_type','limit':'100'},True)]
    for b,a in BRANDS.items():nodes.append(http(b+' metadata','https://graph.facebook.com/v25.0/act_'+a,{'fields':'id,name,currency,timezone_name'}))
    con={}
    for a,b in zip(nodes,nodes[1:]):edge(con,a['name'],b['name'])
    wid,ex=run_temp('metadata',nodes,con,nodes[0]['name'])
    result={'execution':summary(ex),'accounts':{b:output(ex,b+' metadata') for b in BRANDS},'adsets':output(ex,'CLS configured events')}
    Path('/opt/data/tmp/barbri-build').mkdir(parents=True,exist_ok=True)
    Path('/opt/data/tmp/barbri-build/meta-metadata.json').write_text(json.dumps(result,indent=2))
    print(json.dumps({'execution':result['execution'],'accounts':result['accounts'],'cls_adset_pages':len(result['adsets']),'cls_adsets':sum(len(p.get('data',[])) for p in result['adsets'])},indent=2))
