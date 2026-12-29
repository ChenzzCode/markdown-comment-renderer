'use strict';

const lineMarker = /^([ \t]*)\/\/[\/!]?[ \t]*md\b:?[ \t]?/;
const start = /^([ \t]*)\/\*+!?[ \t]*md\b:?[ \t]?/;

function span(selection) {
  const first = selection.start.line;
  const last = selection.end.line - Number(selection.end.line > first && selection.end.character === 0);
  return {first,last};
}

function enclosing(doc, line) {
  for (let i=line; i>=0; i--) {
    const s=doc.lineAt(i).text;
    if (i<line && s.includes('*/')) break;
    if (!start.test(s)) continue;
    for (let j=i; j<doc.lineCount; j++) {
      const t=doc.lineAt(j).text;
      const end=t.indexOf('*/');
      if (end>=0) return t.slice(end+2).trim() ? null : {first:i,last:j};
    }
    break;
  }
}

function unwrap(rows) {
  const first=rows[0], match=start.exec(first);
  const body=rows.slice();
  body[0]=first.slice(match[0].length);
  body[body.length-1]=body.at(-1).replace(/[ \t]?\*\/[ \t]*$/, '');
  if (body.length===1) return [match[1]+body[0]];
  if (!body.at(-1).trim()) body.pop();
  const header=body.shift();
  const result=body.map(row=>row.replace(/^(?:([ \t]*) )?\* ?/, '$1'));
  if (header) result.unshift(match[1]+header);
  return result;
}

function plan(doc,selection,mode) {
  let {first,last}=span(selection);
  const at=i=>doc.lineAt(i).text;
  const rows=()=>Array.from({length:last-first+1},(_,i)=>at(first+i));
  const block=enclosing(doc,first);
  if (mode==='uncomment') {
    if (block && last<=block.last) {
      ({first,last}=block);
      return {first,last,lines:unwrap(rows())};
    }
    if (selection.isEmpty && lineMarker.test(at(first))) {
      while (first>0 && lineMarker.test(at(first-1))) first--;
      while (last+1<doc.lineCount && lineMarker.test(at(last+1))) last++;
    }
    const lines=rows();
    if (!lines.some(s=>lineMarker.test(s))) throw Error('Select an md comment or place the cursor inside one.');
    return {first,last,lines:lines.map(s=>s.replace(lineMarker,'$1'))};
  }
  if (selection.isEmpty) throw Error('Select the lines to comment first.');
  const lines=rows();
  if (block || lines.some(s=>start.test(s)||lineMarker.test(s)))
    throw Error('The selection already contains an md comment. Uncomment it first.');
  if (mode==='block' && lines.some(s=>s.includes('*/')))
    throw Error('The selection contains */. Use Add MD Line Comments instead.');
  if (mode==='line' && lines.some(s=>/\\[ \t]*$/.test(s)))
    throw Error('A trailing backslash may comment out the next line. Use Add MD Block Comment instead.');
  let indent=lines.find(s=>s.trim())?.match(/^[ \t]*/)[0] || '';
  for (const s of lines) {
    if (!s.trim()) continue;
    while (!s.startsWith(indent)) indent=indent.slice(0,-1);
  }
  const prefix=mode==='block'?' *':'// md';
  const result=lines.map(s=>{
    const base=s.trim()?indent:s;
    return base+prefix+(s.length>base.length?' '+s.slice(base.length):'');
  });
  if (mode==='block') result.splice(0,0,indent+'/** md');
  if (mode==='block') result.push(indent+' */');
  return {first,last,lines:result};
}

function registerEdits(vscode,context) {
  for (const mode of ['block','line','uncomment']) {
    context.subscriptions.push(vscode.commands.registerCommand('markdownCommentRenderer.'+mode,async ()=>{
      const editor=vscode.window.activeTextEditor;
      if (!editor) return;
      const doc=editor.document;
      try {
        const edits=editor.selections.map(s=>plan(doc,s,mode)).sort((a,b)=>a.first-b.first);
        if (edits.some((e,i)=>i && edits[i-1].last>=e.first))
          throw Error('Select each group of lines only once.');
        const ok=await editor.edit(builder=>{
          for (const e of edits) {
            const range=new vscode.Range(e.first,0,e.last,doc.lineAt(e.last).text.length);
            builder.replace(range,e.lines.join(doc.eol===vscode.EndOfLine.CRLF?'\r\n':'\n'));
          }
        },{undoStopBefore:true,undoStopAfter:true});
        if (!ok) throw Error('The document changed. Select the lines again.');
      } catch (err) { vscode.window.showInformationMessage(err.message); }
    }));
  }
}
module.exports={plan,registerEdits};
