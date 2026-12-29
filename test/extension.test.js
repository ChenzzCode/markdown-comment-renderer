'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

test('extension activation, hover, cancellation and trusted side preview action',async()=>{
  const root = path.resolve(process.env.CMR_PACKAGE_PATH || __dirname+'/..');
  const text = fs.readFileSync(path.join(root,'examples/power.cpp'),'utf8');
  const lines = text.split(/\r?\n/);
  let changed, firstUri, provider, content, preview, opened, snapshot, notice;
  const doc = {uri:{scheme:'file',toString:()=> 'file:///examples/power.cpp'}, version:1,
    languageId:'cpp', lineCount:lines.length, lineAt:i=>({text:lines[i]})};
  const api = {
    EventEmitter:class {fire(uri){snapshot=content.provideTextDocumentContent(uri);}},
    ColorThemeKind:{Dark:2,HighContrast:3},
    MarkdownString:class {constructor(value){this.value=value;}},
    Range:class {constructor(...args){this.args=args;}},
    Hover:class {constructor(contents,range){this.contents=contents;this.range=range;}},
    Uri:{from:opts=>opts},
    workspace:{
      onDidChangeTextDocument:f=>{changed=f;},textDocuments:[doc],getConfiguration:()=>({get:(_,fallback)=>fallback}),
      registerTextDocumentContentProvider:(_,c)=>{content=c;},
      openTextDocument:async uri=>{snapshot=content.provideTextDocumentContent(uri);}
    },
    ViewColumn:{Beside:-2},
    window:{onDidChangeActiveColorTheme:()=>{},createWebviewPanel:(id,title,col,options)=>{
      assert.equal(title,'Comment Preview');
      assert.equal(options.enableScripts,false);
      opened={webview:{},onDidDispose(){},reveal(){}};
      return opened;
    },activeColorTheme:{kind:2},showInformationMessage:s=>{notice=s;}},
    languages:{registerHoverProvider:(_,p)=>{provider=p;}},
    commands:{
      registerCommand:(_,f)=>{preview=f;},
      executeCommand:async (id,source)=>{assert.equal(id,'markdown.api.render');return source;}
    }
  };
  const old = Module._load;
  try {
    Module._load=function(id,...args){return id==='vscode'?api:old.call(this,id,...args);};
    require(path.join(root,'src/extension.js')).activate({subscriptions:[]});
  } finally {Module._load=old;}
  const hover = (line,cancel=false)=>provider.provideHover(doc,{line},{isCancellationRequested:cancel});
  assert.equal(await hover(7,true),undefined);
  assert.equal(await hover(lines.indexOf('void PowerControl();')),undefined);
  for (const [line,n] of [[7,2],[21,1],[34,1]]) {
    const h = await hover(line);
    const link = h.contents.at(-1);
    const parts = h.contents.slice(0,-1);
    assert.ok(parts.every(p=>p.isTrusted===false && p.supportHtml));
    assert.match(parts.at(-1).value,/^<p align="center"><img /);
    const svg = parts.flatMap(p=>[...p.value.matchAll(/base64,([^"]+)/g)].map(m=>Buffer.from(m[1],'base64').toString()));
    assert.equal(svg.length,n);
    assert.ok(svg.every(s=>s.startsWith('<svg') && s.endsWith('</svg>')));
    if (process.env.CMR_SVG_DIR) svg.forEach((s,i)=>fs.writeFileSync(path.join(process.env.CMR_SVG_DIR,line+'-'+i+'.svg'),s));
    assert.deepEqual(link.isTrusted,{enabledCommands:['markdownCommentRenderer.preview']});
    const args=JSON.parse(decodeURIComponent(link.value.match(/\?(.+)\)$/)[1]));
    assert.equal(args.length,1);
    doc.version++;
    await preview(...args);
    firstUri ||= opened; assert.equal(firstUri,opened);
    assert.match(opened.webview.html,/data:image\/svg/);
    assert.doesNotMatch(opened.webview.html,/MCRIMAGE/);
    assert.equal(notice,undefined);
  }
  lines.unshift('int extra;');
  doc.lineCount++;
  const message=lines.findIndex(s=>s.includes('A->>B:'));
  assert.ok(message>=0);
  lines[message]=lines[message].replace(/A->>B:.*/, 'A->>B: New message');
  changed({document:doc,contentChanges:[{range:{start:{line:0},end:{line:0,character:0}},text:'int extra;\n'}]});
  await new Promise(resolve=>setTimeout(resolve,230));
  assert.ok(snapshot.includes('New message'));
  assert.ok([...opened.webview.html.matchAll(/base64,([^"]+)/g)].some(m=>Buffer.from(m[1],'base64').toString().includes('New message')));
});
