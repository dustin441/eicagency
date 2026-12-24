import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transformSync} from 'esbuild';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const m={exports:{} as {default:React.ComponentType<Record<string,unknown>>}};
vm.runInNewContext(transformSync(readFileSync(new URL('./KpiCards.tsx',import.meta.url),'utf8'),{loader:'tsx',format:'cjs',jsx:'automatic'}).code,{module:m,exports:m.exports,require:(id:string)=>id==='@/lib/utils'?{cn:(...a:string[])=>a.filter(Boolean).join(' ')}:require(id)});
const Card=m.exports.default;
const stats=[{name:'Purchase revenue',value:'$1,000',change:'+10.0%',trend:'up',color:'text-brand-forest',icon:()=>React.createElement('i'),northStar:true}];
test('opt-in dashboard cards match CBA label-first compact surfaces with North Star and delta chip',()=>{
 const html=renderToStaticMarkup(React.createElement(Card,{stats,variant:'dashboard'}));
 assert.match(html,/rounded-xl/);assert.match(html,/North Star/);assert.doesNotMatch(html,/rounded-3xl|hover:scale|hover:shadow-xl/);
 assert.ok(html.indexOf('Purchase revenue')<html.indexOf('$1,000'));
 assert.match(html,/\+10\.0%/);
});
test('default shared KPI design remains unchanged for existing consumers',()=>{
 const html=renderToStaticMarkup(React.createElement(Card,{stats}));assert.match(html,/rounded-3xl/);assert.match(html,/hover:scale/);assert.doesNotMatch(html,/North Star/);
});
