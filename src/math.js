'use strict';
const { mathjax } = require('mathjax-full/js/mathjax.js');
const { TeX } = require('mathjax-full/js/input/tex.js');
const { SVG } = require('mathjax-full/js/output/svg.js');
const { liteAdaptor } = require('mathjax-full/js/adaptors/liteAdaptor.js');
const { RegisterHTMLHandler } = require('mathjax-full/js/handlers/html.js');
require('mathjax-full/js/input/tex/ams/AmsConfiguration.js');
const dom = liteAdaptor();
RegisterHTMLHandler(dom);
const output = new SVG({ fontCache: 'none' });
function formula(source, display, dark) {
  const input = new TeX({packages: ['base', 'ams'], maxMacros: 500, maxBuffer: 4096});
  const doc = mathjax.document('', {InputJax: input, OutputJax: output});
  const box = doc.convert(source, {display});
  return dom.outerHTML(dom.firstChild(box)).replace(/currentColor/g, dark ? '#ddd' : '#252525');
}
module.exports = { formula };
