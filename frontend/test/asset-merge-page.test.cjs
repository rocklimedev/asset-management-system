const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', js)(mod.exports, id => mocks[id] ?? require(id), mod);
  return mod.exports;
}
const target = { id:'target', name:'Retained laptop', categoryId:'laptop', category:{name:'Laptop'}, kind:'HARDWARE', assetTag:'LAP-1', quantity:2, quantityAssigned:1 };
const source = { ...target, id:'source', name:'Duplicate laptop', assetTag:'LAP-2', quantity:1 };
const wrong = { ...source, id:'wrong', name:'Different category monitor', categoryId:'monitor' };
function screen({ generic=false, selected=false, blocked=false, fetching=false }={}) {
  let calls=0;
  let listRequest, previewPath;
  const mockedReact = { ...React, useState: initial => {
    const index=calls++;
    return React.useState(index===1 && selected ? source : initial);
  }};
  const Page = load('pages/AssetMerge.tsx', {
    react:mockedReact,
    'react-router-dom': {useParams:()=>generic ? {} : {assetId:target.id},useSearchParams:()=>[new URLSearchParams('kind=HARDWARE')],useNavigate:()=>()=>{},useLocation:()=>({state:null})},
    '@/components/ui/button': {Button:({variant,size,...props})=>React.createElement('button',props)},
    '@/components/ui/badge': {Badge:({children})=>React.createElement('span',{},children)},
    '@/components/ui/toast': {toast:{add(){}}},
    '@/components/ui/confirm-dialog': {useConfirm:()=>async()=>true},
    '@/components/list/TablePagination': {TablePagination:()=>React.createElement('div',{},'Pagination')},
    '@/services/api/asset.api': {
      useGetAssetQuery:()=>({currentData:{data:target}}),
      useGetAssetsQuery: req => { listRequest=req; return {currentData:{items:[target,source,wrong],total:3}}; },
    },
    '@/simple/kit': {
      Find:({label})=>React.createElement('input',{'aria-label':label}),
      Head:({title})=>React.createElement('h1',{},title),
      Page:({children})=>React.createElement('main',{},children),
      Panel:({title,description,children})=>React.createElement('section',{},React.createElement('h2',{},title),description,children),
      Problem:({children})=>children?React.createElement('p',{role:'alert'},children):null,
      Thumb:()=>React.createElement('span',{}),
    },
    '@/simple/api': {
      useAct:()=>({isPending:false,mutate(){},reset(){}}),
      useAny: path=>{ previewPath=path; return {isFetching:fetching,data:selected?{canMerge:!blocked,conflicts:blocked?['Both assets are assigned to Studio Employee.']:[],result:{quantity:3,units:3,quantityAssigned:1,attachments:4,receipts:2}}:undefined}; },
      request:()=>{},
    },
    '@/lib/utils':{cn:(...args)=>args.filter(Boolean).join(' ')},
  }).default;
  const html=renderToStaticMarkup(React.createElement(Page));
  return {html,listRequest,previewPath};
}
test('inventory merge route lets user choose a retained record', () => {
  const {html,listRequest}=screen({generic:true});
  assert.match(html,/<h1>Merge assets<\/h1>/);
  assert.match(html,/Select asset to retain/);
  assert.equal(listRequest.kind,'HARDWARE');
  assert.doesNotMatch(html,/role="dialog"/);
});
test('from an item the candidate list excludes itself and only includes the same category', () => {
  const {html,listRequest,previewPath}=screen();
  assert.equal(listRequest.categoryId,'laptop');
  assert.equal(listRequest.kind,'HARDWARE');
  assert.equal(previewPath,null);
  assert.match(html,/Duplicate laptop/);
  assert.doesNotMatch(html,/Different category monitor/);
  assert.equal(html.match(/Retained laptop/g).length,1);
  assert.match(html,/<button disabled=""[^>]*>[^<]*<svg[^>]*[\s\S]*?Merge assets<\/button>/);
});
test('preview presents merged counts, swap option and a conflict-free confirmation action', () => {
  const {html,previewPath}=screen({selected:true});
  assert.equal(previewPath,'/assets/target/merge-preview/source');
  assert.match(html,/No custody conflicts found/);
  assert.match(html,/Swap retained asset/);
  assert.match(html,/Physical units/);
  assert.match(html,/Asset images &amp; documents/);
  assert.match(html,/Receiving records/);
  assert.doesNotMatch(html,/Merge blocked/);
});
test('conflicts explain why merge is blocked and keep the destructive action disabled', () => {
  const {html}=screen({selected:true,blocked:true});
  assert.match(html,/Merge blocked/);
  assert.match(html,/Both assets are assigned to Studio Employee/);
  assert.match(html,/<button disabled=""[^>]*>[\s\S]*?Merge assets<\/button>/);
  assert.doesNotMatch(html,/No custody conflicts found/);
});
test('asset merge routes are in Inventory and appear in search', () => {
  const {sectionOf,crumbsFor,PAGES}=load('components/layout/nav-config.ts');
  assert.equal(sectionOf('/inventory/target/merge').to,'/inventory');
  assert.deepEqual(crumbsFor('/inventory/target/merge'),[{label:'Inventory',to:'/inventory'},{label:'Merge assets'}]);
  assert.ok(PAGES.some(page=>page.to==='/inventory/merge'&&page.label==='Merge assets'));
});
