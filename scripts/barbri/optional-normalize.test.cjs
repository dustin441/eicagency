const test=require('node:test'),assert=require('node:assert/strict');
test('LinkedIn mapping keeps purchase revenue unknown and rejects incomplete data',()=>{
 const {normalize}=require('./optional-normalize.cjs');
 const input={account:{id:506550385,currency:'USD'},brand:'cls',campaigns:[{id:7,name:'Advanced Paralegal leads'}],analytics:[{pivotValues:['urn:li:sponsoredCampaign:7'],dateRange:{start:{year:2026,month:12,day:17}},costInLocalCurrency:'12.34',impressions:10,clicks:2,externalWebsiteConversions:3,oneClickLeads:4}]};
 const r=normalize(input)[0];assert.equal(r.spend,12.34);assert.equal(r.leads,4);assert.equal(r.conversions,3);assert.equal(r.purchase_value,null);assert.equal(r.purchases,null);assert.equal(r.conversion_value,null);assert.equal(r.product,'Advanced Paralegal');assert.equal(r.timezone,'UTC');assert.equal(r.campaign_name,'Advanced Paralegal leads');
 assert.throws(()=>normalize({...input,analytics:[{...input.analytics[0],clicks:undefined}]}));
 assert.throws(()=>normalize({...input,account:{id:515630511,currency:'USD'}}));
 assert.throws(()=>normalize({...input,campaigns:[]}));
 const delayed=normalize({...input,analytics:[{...input.analytics[0],costInLocalCurrency:undefined,impressions:0,clicks:0}]})[0];assert.equal(delayed.spend,0);
 assert.equal(normalize({...input,analytics:[{...input.analytics[0],costInLocalCurrency:'-2E-16'}]})[0].spend,-2e-16);
});
