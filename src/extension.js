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
  async function paint() {
    const active = panel;
    if (!active || !current) return;
    const ticket = ++revision;
    const source = current.text;
    const kind = vscode.window.activeColorTheme.kind;
    const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
    const {html} = await render(source,dark,4000);
    let body;
    try {
      const images = [];
      const markdown = html.replace(/<img src="data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+"(?: width="\d+" height="\d+")?>/g,
        tag=>'MCRIMAGE'+(images.push(tag)-1)+'END');
      body = await vscode.commands.executeCommand('markdown.api.render',markdown);
      if (typeof body==='string') body=body.replace(/<p([^>]*)>\s*(MCRIMAGE\d+END)\s*<\/p>/g,'<p class="mcr-display">$2</p>').replace(/MCRIMAGE(\d+)END/g,(key,n)=>images[n] || key);
      if (typeof body !== 'string') throw Error('No renderer');
    } catch {
      body = '<pre>'+source.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</pre>';
    }
    if (ticket!==revision || panel!==active) return;
    active.webview.html = '<!doctype html><html><head><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src data:; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;">'+
      '<style>body{font:var(--vscode-font-size) var(--vscode-font-family);line-height:1.6;padding:16px 22px;color:var(--vscode-editor-foreground);overflow-wrap:anywhere}img{max-width:100%;height:auto}p.mcr-display img{display:block;margin:16px auto}img[width]{display:block;width:100%;margin:16px auto}pre{overflow:auto;padding:12px;background:var(--vscode-textCodeBlock-background)}table{border-collapse:collapse}td,th{padding:5px 12px;border:1px solid var(--vscode-panel-border)}h2{border-bottom:1px solid var(--vscode-panel-border);padding-bottom:6px}</style></head><body>'+
      body+'</body></html>';
  }
  const targets = new Map();
  let serial = 0;
  function update(text) {
    if (current.text === text) return;
    current.text = text;
    changed.fire(uri);
    return paint();
  }
  const config = doc => vscode.workspace.getConfiguration('markdownCommentRenderer', doc.uri);
  function comment(doc,line) {
    return extract(doc,line,Math.min(1500,Math.max(10,Math.floor(config(doc).get('maxLines',300)))));
  }
  context.subscriptions.push(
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
          current={source:editor.document.uri.toString(),line:block.first,text:current?.text};
          await update(block.text);
        }
      }
      if (!current) return vscode.window.showInformationMessage('Select an md comment first.');
      await vscode.workspace.openTextDocument(uri);
      await vscode.commands.executeCommand('markdown.showLockedPreviewToSide',uri);
    }),
    {dispose(){clearTimeout(timer);}},
    vscode.workspace.onDidChangeTextDocument(({document,contentChanges})=>{
      for (const target of targets.values()) {
        if (target.doc !== document) continue;
        const first = target.line;
        for (const {range,text} of contentChanges) {
          if (range.end.line < first || (range.end.line===first && range.end.character===0))
            target.line += text.split('\n').length-1-(range.end.line-range.start.line);
        }
      }
      if (!current || document.uri.toString()!==current.source || !contentChanges.length) return;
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
          update(block.text);
        } else update('*Comment unavailable. Reopen the preview from a valid md comment.*');
      },180);
    }),
    vscode.languages.registerHoverProvider('*',{
      async provideHover(doc,pos,token) {
        if (doc.uri.scheme===scheme || doc.languageId==='markdown') return;
        const block = comment(doc,pos.line);
        if (!block?.text || block.text.length>64000 || token.isCancellationRequested) return;
        const kind = vscode.window.activeColorTheme.kind;
        const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
        const {sections} = await render(block.text,dark,config(doc).get('maxWidth',480));
        if (token.isCancellationRequested) return;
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
      current = {source:doc.uri.toString(),line:block.first,text:current?.text};
      try {
        if (!panel) {
          panel = vscode.window.createWebviewPanel('markdownCommentRenderer.preview','Comment Preview',
            {viewColumn:vscode.ViewColumn.Beside,preserveFocus:true},
            {enableScripts:false,enableCommandUris:false,localResourceRoots:[]});
          panel.onDidDispose(()=>{panel=undefined;revision++;});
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
