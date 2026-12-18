const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workflow=JSON.parse(fs.readFileSync(path.join(__dirname,'google-workflow.json'),'utf8'));
function normalize(brand,actions,name='Advanced Paralegal'){
 const n=workflow.nodes.find(n=>n.name===`${brand} normalize`);
 const delivery={campaign:{id:'123',name},segments:{date:'2026-12-17'},metrics:{costMicros:'123450000',impressions:'1500',clicks:'50',conversions:99,conversionsValue:9999}};
 const dollar=()=>({all:()=>[{json:{results:[delivery]}}]});
 const clock={setZone(){return this},minus(){return this},toFormat(){return '2026-12-17'}};
 const result=new Function('$input','$','$now',n.parameters.jsCode)({all:()=>[{json:{results:actions.map(([id,value,revenue])=>({campaign:{id:'123'},segments:{date:'2026-12-17',conversionAction:`customers/0/conversionActions/${id}`},metrics:{conversions:value,conversionsValue:revenue}}))}}]},dollar,clock);
 return JSON.parse(result[0].json.rows)[0];
}
test('primary action IDs own purchases and revenue, not generic conversion totals or aliases',()=>{
 const r=normalize('barreview',[['790929353',3,450],['7186619904',8,800],['6620438874',9,900]]);
 assert.equal(r.spend,123.45);assert.equal(r.purchases,3);assert.equal(r.purchase_value,450);assert.equal(r.conversions,99);
});
test('AdaptiBar conversion value is not silently renamed purchase revenue',()=>{
 const r=normalize('adaptibar',[['6512581651',11,2000]]);
 assert.equal(r.purchases,null);assert.equal(r.purchase_value,null);assert.equal(r.conversion_value,9999);
});
test('CLS products use campaign names with advanced precedence and exact lead actions',()=>{
 const r=normalize('cls',[['6550465678',6,6],['575611888',1,0],['6545473137',2,100]]);
 assert.equal(r.product,'Advanced Paralegal');assert.equal(r.leads,7);assert.equal(r.purchases,2);
});
test('Google source graph contains only searchStream reads, managed auth and stable campaign/date upserts',()=>{
 const http=workflow.nodes.filter(n=>n.type.endsWith('.httpRequest'));
 assert.equal(http.length,13);
 for(const n of http){assert.ok(n.credentials);assert.match(n.parameters.url,/oauth2.googleapis.com\/token|googleAds:searchStream$/);}
 for(const n of workflow.nodes.filter(n=>n.type.endsWith('.postgres')))assert.match(n.parameters.query,/ON CONFLICT\(campaign_id,date\)/);
 assert.equal(JSON.stringify(workflow).includes('all_conversions'),false);
 assert.equal(JSON.stringify(workflow).includes('ya29.'),false);
});
