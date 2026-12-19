function normalize({account,brand,campaigns,analytics}) {
 const accounts={barreview:'515630511',pe:'511378312',cls:'506550385'};
 if(String(account.id)!==accounts[brand] || account.currency!=='USD')throw Error('Unverified account/currency');
 if(!Array.isArray(analytics)||analytics.length>=15000)throw Error('Analytics incomplete or result cap reached');
 const names=new Map(campaigns.map(c=>[String(c.id),c.name]));
 const number=(v,nullable=false,signed=false)=>{if(v==null&&nullable)return null;if(v==null||!Number.isFinite(Number(v))||(!signed&&Number(v)<0))throw Error('Invalid numeric provider field');return Number(v)};
 const seen=new Set();
 return analytics.map(a=>{
  const id=a.pivotValues?.[0]?.match(/^urn:li:sponsoredCampaign:(\d+)$/)?.[1],d=a.dateRange?.start;
  if(!id||!d||!names.get(id))throw Error('Missing campaign identity/date');
  const date=`${d.year}-${String(d.month).padStart(2,'0')}-${String(d.day).padStart(2,'0')}`;
  if(new Date(date).toISOString().slice(0,10)!==date||seen.has(id+'|'+date))throw Error('Duplicate or invalid date');seen.add(id+'|'+date);
  const name=names.get(id),s=name.toLowerCase();
  const product=brand!=='cls'?'Other':s.includes('advanced paralegal')?'Advanced Paralegal':s.includes('legal nurse')?'Legal Nurse':s.includes('paralegal')?'Paralegal':'Other';
  return {date,campaign_id:id,campaign_name:name,account_id:String(account.id),currency:account.currency,timezone:'UTC',spend:number(a.costInLocalCurrency??(a.impressions===0&&a.clicks===0?0:undefined),false,true),impressions:number(a.impressions),clicks:number(a.clicks),purchases:null,purchase_value:null,leads:number(a.oneClickLeads,true),checkouts:null,conversion_value:number(a.conversionValueInLocalCurrency,true),conversions:number(a.externalWebsiteConversions,true),product,updated_at:new Date().toISOString()};
 });
}
if(typeof module!=='undefined')module.exports={normalize};
