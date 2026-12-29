'use strict';
const vscode = require('vscode');
const { extract } = require('./comments');
const { render } = require('./render');

const command = 'markdownCommentRenderer.preview';
const scheme = 'markdown-comment-renderer';

function activate(context) {
  require('./edit').registerEdits(vscode,context);
  const uri = vscode.Uri.from({scheme,path:'/Comment Preview.md'});
  const changed = new vscode.EventEmitter();
  let current, timer, panel, revision=0;
  let follow=false, cursorTimer, latest, activeDoc;
  const issues=vscode.languages.createDiagnosticCollection('Markdown Comment Renderer');
  function diagnose(doc,block,errors) {
    if (doc.isClosed) return;
    const keep=(issues.get(doc.uri)||[]).filter(d=>d.range.start.line<block.first || d.range.start.line>block.last);
    if(config(doc).get('diagnostics',true)) for(const error of errors) {
      const line=Math.min(block.last,block.start+error.line);
      const raw=doc.lineAt(line).text;
      const content=block.text.split('\n')[error.line]||'';
      const start=Math.min(raw.length,Math.max(0,raw.indexOf(content))+error.column-1);
      const diagnostic=new vscode.Diagnostic(new vscode.Range(line,start,line,Math.min(raw.length,start+1)),error.message,vscode.DiagnosticSeverity.Error);
      diagnostic.source='Mermaid';
      keep.push(diagnostic);
    }
    issues.set(doc.uri,keep);
  }
  function send() {
    if(panel && latest) return panel.webview.postMessage({...latest,follow});
  }
  async function receive(m) {
    if(!panel || !m) return;
    if(m.type==='ready') return send();
    if(m.type==='toggle') {
      follow=!follow;
      panel.webview.postMessage({type:'preview',follow});
      if(follow) track(vscode.window.activeTextEditor);
      return;
    }
    if(m.type!=='export'|| !latest || m.revision!==latest.revision || !Number.isInteger(m.index)) return;
    const chart=latest.charts[m.index];
    if(!chart || !['SVG','PNG'].includes(m.format)) return;
    const png=m.format==='PNG';
    if(png && (typeof m.data!=='string'||m.data.length>32000000||!m.data.startsWith('data:image/png;base64,iVBORw0KGgo'))) return;
    const bytes=Buffer.from((png?m.data:chart).split(',')[1],'base64');
    try {
      const dest=await vscode.window.showSaveDialog({saveLabel:'Export '+m.format,filters:{[m.format]:[m.format.toLowerCase()]}});
      if(dest) await vscode.workspace.fs.writeFile(dest,bytes);
    } catch(e){vscode.window.showErrorMessage('Diagram export failed. '+e.message);}
  }
  function track(editor) {
    clearTimeout(cursorTimer);
    if(!follow || !panel || !editor || editor.document.languageId==='markdown') return;
    cursorTimer=setTimeout(()=>{
      const doc=editor.document;
      if(!follow || !panel || doc.isClosed || doc.uri.scheme===scheme) return;
      const block=comment(doc,editor.selection.active.line);
      if(!block?.text || block.text.length>64000 || (activeDoc===doc && current.line===block.first && current.text===block.text)) return;
      clearTimeout(timer);
      activeDoc=doc;
      current={source:doc.uri.toString(),line:block.first};
      update(block.text);
    },100);
  }
  async function paint() {
    const active = panel;
    if (!active || !current) return;
    const ticket = ++revision;
    const source = current.text;
    const kind = vscode.window.activeColorTheme.kind;
    const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
    const doc=activeDoc;
    const {html,errors}=await render(source,dark,4000,config(doc).get('mermaidTheme','auto'),()=>ticket!==revision);
    if(ticket!==revision || active!==panel) return;
    const block=!doc.isClosed && current.line>=0 && current.line<doc.lineCount && comment(doc,current.line);
    if(block?.text===source) diagnose(doc,block,errors);
    const images=[],charts=[],tags=[];
    const prefix='MCR'+require('node:crypto').randomBytes(12).toString('hex');
    let body;
    try {
      const markdown=html.replace(/<img src="(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)"( width="\d+" height="\d+")?>/g,
        (tag,src,size)=>{
          images.push(src);
          if(size)charts.push(src);
          return prefix+(tags.push(tag)-1)+'END';
        });
      body=await vscode.commands.executeCommand('markdown.api.render',markdown);
      body=body.replace(new RegExp(prefix+'(\\d+)END','g'),(_,n)=>tags[n]);
    } catch {
      body='<pre>'+source.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</pre>';
    }
    if(ticket!==revision || active!==panel) return;
    latest={type:'preview',key:current.source+'#'+current.line,revision:ticket,body,images,charts};
    return send();
  }
  const targets = new Map();
  let serial = 0;
  function update(text) {
    if (current.text === text) {
      if(panel && latest?.revision!==revision) return paint();
      return;
    }
    current.text = text;
    changed.fire(uri);
    return paint();
  }
  const config = doc => vscode.workspace.getConfiguration('markdownCommentRenderer', doc.uri);
  function comment(doc,line) {
    return extract(doc,line,Math.min(1500,Math.max(10,Math.floor(config(doc).get('maxLines',300)))));
  }
  context.subscriptions.push(
    issues,
    vscode.window.onDidChangeTextEditorSelection(e=>track(e.textEditor)),
    vscode.window.onDidChangeActiveTextEditor(track),
    vscode.workspace.onDidCloseTextDocument(doc=>{
      issues.delete(doc.uri);
      for(const [id,t] of targets) if(t.doc===doc) targets.delete(id);
    }),
    vscode.workspace.onDidChangeConfiguration(e=>{
      if(e.affectsConfiguration('markdownCommentRenderer')){
        issues.clear();
        if(activeDoc && e.affectsConfiguration('markdownCommentRenderer.followCursor'))
          follow=config(activeDoc).get('followCursor',false);
        paint();
      }
    }),
    vscode.workspace.registerTextDocumentContentProvider(scheme,{
      onDidChange: changed.event,
      provideTextDocumentContent() { return current?.text || ''; }
    }),
    changed,
    vscode.window.onDidChangeActiveColorTheme(()=>paint()),
    vscode.commands.registerCommand('markdownCommentRenderer.native',async ()=>{
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        const block = comment(editor.document,editor.selection.active.line);
        if (block?.text) {
          activeDoc=editor.document;
          current={source:editor.document.uri.toString(),line:block.first,text:current?.text};
          await update(block.text);
        }
      }
      if (!current) return vscode.window.showInformationMessage('Select an md comment first.');
      await vscode.workspace.openTextDocument(uri);
      await vscode.commands.executeCommand('markdown.showLockedPreviewToSide',uri);
    }),
    {dispose(){clearTimeout(timer);clearTimeout(cursorTimer);targets.clear();revision++;}},
    vscode.workspace.onDidChangeTextDocument(({document,contentChanges})=>{
      if(contentChanges.length) issues.delete(document.uri);
      for (const target of targets.values()) {
        if (target.doc !== document) continue;
        const first = target.line;
        for (const {range,text} of contentChanges) {
          if (range.end.line < first || (range.end.line===first && range.end.character===0))
            target.line += text.split('\n').length-1-(range.end.line-range.start.line);
        }
      }
      if (!current || document.uri.toString()!==current.source || !contentChanges.length) return;
      if(latest?.revision!==revision) revision++;
      // Track the opening line across insertions above the comment.
      const before = current.line;
      for (const {range,text} of contentChanges) {
        if (range.end.line < before || (range.end.line===before && range.end.character===0)) {
          current.line += text.split('\n').length-1-(range.end.line-range.start.line);
        }
      }
      clearTimeout(timer);
      timer = setTimeout(()=>{
        if (!current || document.uri.toString()!==current.source) return;
        const block = current.line>=0 && current.line<document.lineCount && comment(document,current.line);
        if (block?.text && block.text.length<=64000) {
          current.line=block.first;
          if(latest?.key!==current.source+'#'+current.line) revision++;
          update(block.text);
        } else update('*Comment unavailable. Reopen the preview from a valid md comment.*');
      },config(document).get('refreshDelay',180));
    }),
    vscode.languages.registerHoverProvider('*',{
      async provideHover(doc,pos,token) {
        if (doc.uri.scheme===scheme || doc.languageId==='markdown') return;
        const block = comment(doc,pos.line);
        if (!block?.text || block.text.length>64000 || token.isCancellationRequested) return;
        const kind = vscode.window.activeColorTheme.kind;
        const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
        const version=doc.version;
        const stale=()=>token.isCancellationRequested || version!==doc.version || doc.isClosed;
        const {sections,errors}=await render(block.text,dark,config(doc).get('maxWidth',480),config(doc).get('mermaidTheme','auto'),stale);
        if (stale()) return;
        diagnose(doc,block,errors);
        const contents = sections.map(section=>{
          const part = new vscode.MarkdownString(section);
          part.supportHtml = true;
          part.isTrusted = false;
          return part;
        });
        // Do not send file URIs through Markdown command links. VS Code can rewrite them.
        const id = ++serial;
        targets.set(id,{doc,line:block.first});
        if (targets.size > 32) targets.delete(targets.keys().next().value);
        const args = encodeURIComponent(JSON.stringify([id]));
        const link = new vscode.MarkdownString('[Open Preview to the Side](command:'+command+'?'+args+')');
        link.isTrusted = {enabledCommands:[command]};
        contents.push(link);
        return new vscode.Hover(contents,new vscode.Range(block.first,0,block.last,doc.lineAt(block.last).text.length));
      }
    }),
    vscode.commands.registerCommand(command,async (id)=>{
      const editor = vscode.window.activeTextEditor;
      const target = targets.get(Number(id));
      const doc = target?.doc ?? editor?.document;
      const line = target?.line ?? editor?.selection.active.line;
      const block = doc && !doc.isClosed && Number.isInteger(line) && line>=0 && line<doc.lineCount
        ? comment(doc,line) : undefined;
      if (!block?.text || block.text.length>64000) {
        return vscode.window.showInformationMessage('Place the cursor inside a valid md comment.');
      }
      clearTimeout(timer);
      clearTimeout(cursorTimer);
      activeDoc=doc;
      current = {source:doc.uri.toString(),line:block.first,text:current?.text};
      try {
        if (!panel) {
          panel = vscode.window.createWebviewPanel('markdownCommentRenderer.preview','Comment Preview',
            {viewColumn:vscode.ViewColumn.Beside,preserveFocus:true},
            {enableScripts:true,enableCommandUris:false,localResourceRoots:[]});
          follow=config(doc).get('followCursor',false);
          panel.webview.onDidReceiveMessage(receive);
          panel.webview.html=require('./preview').shell();
          panel.onDidDispose(()=>{panel=undefined;latest=undefined;clearTimeout(cursorTimer);revision++;});
          context.subscriptions.push(panel);
        } else panel.reveal(panel.viewColumn,true);
        if (current.text===block.text) await paint();
        else await update(block.text);
      } catch (error) {
        vscode.window.showErrorMessage('Could not open Comment Preview. '+error.message);
      }
    })
  );
}
module.exports = {activate,deactivate:require('./diagrams').dispose};
