import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const index = read('index.html');
const cards = JSON.parse(read('cards.json'));
const drugs = JSON.parse(read('drugs.json'));
const staging = JSON.parse(read('staging.json'));
const markers = JSON.parse(read('markers.json'));
const protocols = JSON.parse(read('regimens.json'));
const application = read('app.js');
const stylesheet = read('style.css');

function replaceOnce(html, pattern, replacement) {
  if ([...html.matchAll(pattern)].length !== 1) throw new Error('Expected one HTML block: ' + pattern);
  return html.replace(pattern, () => replacement);
}

const serialize = value => JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');
const dataScript = 'window.ONCO_CARDS=' + serialize(cards) + ';\nwindow.ONCO_DRUGS=' + serialize(drugs) + ';\nwindow.ONCO_REGIMENS=' + serialize(protocols) + ';\nwindow.ONCO_MARKERS=' + serialize(markers) + ';\nwindow.ONCO_STAGING=' + serialize(staging) + ';';
if (/<\/script/i.test(application) || /<\/style/i.test(stylesheet)) throw new Error('Embedded code contains a closing HTML tag');

let output = replaceOnce(index, /<style>[\s\S]*?<\/style>/gi, '<style>' + stylesheet + '</style>');
output = replaceOnce(output, /<script>window\.ONCO_CARDS=[\s\S]*?<\/script>/gi, '<script>' + dataScript + '</script>');
output = replaceOnce(output, /<script>const DATA=[\s\S]*?<\/script>/gi, '<script>' + application + '</script>');

function addContentSecurityPolicy(html) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  const hashes = scripts.map(([, script]) => {
    const digest = createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64');
    return "'sha256-" + digest + "'";
  });
  const localScripts = /<script\s+src=/i.test(html) ? ["'self'"] : [];
  const scriptSources = [...localScripts, ...hashes].join(' ') || "'none'";
  const directives = [
    "default-src 'none'",
    "script-src " + scriptSources,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'none'",
  ];
  const meta = '<meta http-equiv="Content-Security-Policy" content="' + directives.join('; ') + '">';
  const existingPolicy = /<meta http-equiv="Content-Security-Policy"[^>]*>/gi;
  if (html.search(existingPolicy) !== -1) return replaceOnce(html, existingPolicy, meta);
  return replaceOnce(html, /<head>/gi, '<head>' + meta);
}

const pages = new Map([
  ['index.html', output],
  ['learning-library.html', read('learning-library.html')],
  ['carcinogenesis.html', read('carcinogenesis.html')],
]);
for (const [name, html] of pages) {
  const secured = addContentSecurityPolicy(html);
  if (process.argv.includes('--check')) {
    if (read(name) !== secured) throw new Error('Run node scripts/build.mjs to synchronize ' + name);
  } else {
    writeFileSync(new URL('../' + name, import.meta.url), secured);
  }
}
