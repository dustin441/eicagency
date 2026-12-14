import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

async function guard(user: unknown, profile: unknown, tenant = 'eic') {
 process.env.NEXT_PUBLIC_TENANT_ID = tenant;
 const result = await build({ entryPoints: ['src/lib/auth-guard.ts'], bundle: true, platform: 'node', format: 'cjs', write: false, plugins: [{ name: 'auth-fixture', setup(b) {
   b.onResolve({ filter: /^next\/navigation$|^@\/utils\/supabase\/server$/ }, args => ({ path: args.path, namespace: 'fixture' }));
   b.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path === 'next/navigation' ? 'export const redirect = path => { throw new Error("REDIRECT:"+path); };' : `export const createClient = async () => ({ auth: { getUser: async () => ({data:{user:${JSON.stringify(user)}}}) }, from: () => ({ select() { return this }, eq() { return this }, single: async () => ({data:${JSON.stringify(profile)}}) }) });` }));
 }}] });
 const m = { exports: {} as { requireClientAccess: (id: string) => Promise<unknown> } };
 new Function('module', 'exports', 'require', result.outputFiles[0].text)(m, m.exports, () => { throw new Error('unexpected import'); });
 return m.exports.requireClientAccess('spartaco');
}
test('anonymous caller fails closed before private report reads', async () => {
 await assert.rejects(guard(null, null), /REDIRECT:\/login/);
});
test('unrelated client caller fails closed', async () => {
 await assert.rejects(guard({id:'synthetic'}, {role:'client', client_access:['nsi']}), /REDIRECT:/);
});
test('unrelated deployment tenant fails closed even for elevated user', async () => {
 await assert.rejects(guard({id:'synthetic'}, {role:'super_admin', client_access:['spartaco']}, 'scott-social'), /REDIRECT:/);
});
test('authorized client retains access', async () => {
 await guard({id:'synthetic'}, {role:'client', client_access:['spartaco']});
});
test('saved report index and detail authorize before resolving private config', async () => {
 for (const [file, read] of [['src/app/dashboard/spartaco/wrapups/page.tsx', 'getSpartacoWrapups('], ['src/app/dashboard/spartaco/wrapups/[slug]/page.tsx', 'fetchSpartacoProductWrapup(']]) {
   const text = await readFile(file, 'utf8');
   const gate = text.indexOf("await requireClientAccess('spartaco')");
   assert.ok(gate >= 0 && gate < text.indexOf(read, gate));
 }
});
