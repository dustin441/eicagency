"""Read-only seven-complete-day reconciliation. No ad mutation endpoints.
Run in the authorized Hermes environment; no secrets are printed or persisted.
"""
import datetime, importlib.util, json, os, urllib.parse, urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo
spec = importlib.util.spec_from_file_location('barbri_readonly', '/opt/data/integrations/barbri-google-ads/accounts.py')
assert spec is not None and spec.loader is not None
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
api = module.Ads()
config = {
 'barreview': ('2790524776','America/Chicago','790929353'),
 'adaptibar': ('7408201849','America/Chicago',None),
 'pe': ('3409635420','America/Chicago','7093373508'),
 'cls': ('8058569892','America/Chicago','6550465678'),
 'criticalpass': ('3221906311','America/Los_Angeles',None),
 'powerscore': ('7860414080','America/New_York','6545470692'),
}
headers = {'apikey':os.environ['SUPABASE_SERVICE_ROLE_KEY'], 'Authorization':'Bearer '+os.environ['SUPABASE_SERVICE_ROLE_KEY']}
results = []
for brand,(cid,tz,action) in config.items():
 end = datetime.datetime.now(ZoneInfo(tz)).date()-datetime.timedelta(days=1)
 start = end-datetime.timedelta(days=6)
 window = f"segments.date BETWEEN '{start}' AND '{end}'"
 native = api.query(cid,'SELECT metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM customer WHERE '+window)
 spend = sum(float(r['metrics'].get('costMicros',0))/1e6 for r in native)
 metrics = native
 if action:
  action_filter = f"segments.conversion_action = 'customers/{cid}/conversionActions/{action}'"
  if brand == 'cls':
   action_filter = f"segments.conversion_action IN ('customers/{cid}/conversionActions/6550465678','customers/{cid}/conversionActions/575611888')"
  metrics = api.query(cid,"SELECT segments.conversion_action, metrics.conversions, metrics.conversions_value FROM customer WHERE "+window+' AND '+action_filter)
 field = 'leads' if brand=='cls' else 'purchases' if action else 'conversion_value' if brand=='adaptibar' else 'conversions'
 ns = sum(float(r['metrics'].get('conversionsValue' if field=='conversion_value' else 'conversions',0)) for r in metrics)
 revenue = sum(float(r['metrics'].get('conversionsValue',0)) for r in metrics)
 rows=[];offset=0
 while True:
  query=urllib.parse.urlencode({'select':'date,campaign_id,spend,purchases,purchase_value,leads,conversion_value,conversions','and':f'(date.gte.{start},date.lte.{end})','order':'date.asc,campaign_id.asc','limit':1000,'offset':offset})
  url=os.environ['SUPABASE_URL'].rstrip('/')+'/rest/v1/barbri_'+brand+'_google?'+query
  with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=60) as response:page=json.load(response)
  rows+=page
  if len(page)<1000:break
  offset+=1000
 db_spend=sum(float(r['spend']) for r in rows);db_ns=sum(float(r[field] or 0) for r in rows)
 value_field='purchase_value' if action and brand!='cls' else 'conversion_value'
 db_value=sum(float(r[value_field] or 0) for r in rows)
 def delta(a,b):return (b-a)/abs(a)*100 if a else 0 if b==0 else None
 result={'brand':brand,'platform':'Google','account_id':cid,'timezone':tz,'start':str(start),'end':str(end),'rows':len(rows),'spend_platform':spend,'spend_supabase':db_spend,'spend_difference_pct':delta(spend,db_spend),'north_star_field':field,'north_star_platform':ns,'north_star_supabase':db_ns,'north_star_difference_pct':delta(ns,db_ns),'action_id':action,'value_platform':revenue,'value_supabase':db_value,'value_difference_pct':delta(revenue,db_value)}
 results.append(result)
print(json.dumps(results,indent=2))
