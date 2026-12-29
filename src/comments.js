'use strict';

const marker = /^\s*(?:\/\/[\/!]?|#|--|;+|%|')\s*md\b:?[ \t]?/;
const opening = /(\/\*+!?|\/-|"""|''')\s*md\b:?[ \t]?/;
const closeFor = token => token.startsWith('/*') ? '*/' : token === '/-' ? '-/' : token;

function extract(doc, line, limit = 300) {
  const at = i => doc.lineAt(i).text;
  function result(first,last,rows) {
    const raw=rows.join('\n');
    const skipped=raw.slice(0,raw.length-raw.trimStart().length).split('\n').length-1;
    return {first,last,text:raw.trim(),start:first+skipped};
  }
  if (marker.test(at(line))) {
    let first = line, last = line;
    while (first > 0 && line - first < limit && marker.test(at(first-1))) first--;
    while (last + 1 < doc.lineCount && last-first < limit && marker.test(at(last+1))) last++;
    if (last-first >= limit) return;
    const rows = [];
    for (let i = first; i <= last; i++) rows.push(at(i).replace(marker, ''));
    return result(first,last,rows);
  }
  for (let first = line; first >= 0 && line-first < limit; first--) {
    const found = opening.exec(at(first));
    if (!found) continue;
    const end = closeFor(found[1]);
    const rows = [];
    for (let i = first; i < Math.min(doc.lineCount, first + limit); i++) {
      let s = i === first ? at(i).slice(found.index + found[0].length) : at(i);
      const col = s.indexOf(end);
      if (col >= 0) s = s.slice(0, col);
      if (end === '*/' && i > first) s = s.replace(/^\s*\* ?/, '');
      rows.push(s);
      if (col >= 0) {
        if (i < line) return;
        return result(first,i,rows);
      }
    }
    return;
  }
}

// Keep literal code untouched, even if it contains dollar signs or shorter fences.
function blocks(text) {
  const result = [];
  let buffer = [], fence;
  function flush(kind) {
    if (buffer.length) result.push({ kind, value: buffer.join('\n') });
    buffer = [];
  }
  for (const row of text.split(/\r?\n/)) {
    if (!fence) {
      const m = /^\s*([\x60]{3,}|~{3,})\s*(.*)$/.exec(row);
      if (m) {
        flush('prose');
        fence = { token: m[1], mermaid: /^mermaid$/i.test(m[2].trim()) };
      }
      buffer.push(row);
    } else {
      buffer.push(row);
      const t = row.trim();
      if (t.length >= fence.token.length && [...t].every(c => c === fence.token[0])) {
        flush(fence.mermaid ? 'diagram' : 'code');
        fence = undefined;
      }
    }
  }
  flush(fence ? 'code' : 'prose');
  return result;
}

module.exports = { extract, blocks };
