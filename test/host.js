'use strict';
// Run with --extensionTestsPath from an isolated VS Code profile.
const vscode = require('vscode');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
exports.run = async function () {
  const report = process.env.CMR_TEST_REPORT;
  try {
    const { publisher, name } = require('../package.json');
    const ext = vscode.extensions.getExtension(publisher + '.' + name);
    assert.ok(ext);
    await ext.activate();
    const file = vscode.Uri.file(path.resolve(__dirname,'../examples/power.cpp'));
    const d = await vscode.workspace.openTextDocument(file);
    const editor = await vscode.window.showTextDocument(d);
    const counts = [];
    for (const line of [7,21,34]) {
      const hovers = await vscode.commands.executeCommand('vscode.executeHoverProvider',file,new vscode.Position(line,5));
      const body = hovers.flatMap(h=>h.contents).map(m=>m.value).join('\n');
      assert.ok(body.includes('command:markdownCommentRenderer.preview'),body.slice(0,80));
      counts.push((body.match(/data:image\/svg\+xml;base64/g)||[]).length);
    }
    assert.deepEqual(counts,[2,1,1]);
    editor.selection = new vscode.Selection(7,0,7,0);
    await vscode.commands.executeCommand('markdownCommentRenderer.preview');
    assert.ok(vscode.window.tabGroups.all.some(group=>group.tabs.some(tab=>tab.label==='Comment Preview')));
    fs.writeFileSync(report, JSON.stringify({vscode:vscode.version, counts, preview:true}));
  } catch(e) {
    fs.writeFileSync(report,String(e.stack));
    throw e;
  }
};
