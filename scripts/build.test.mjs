import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import configure from '../eleventy.config.js';

const repo = path.resolve(import.meta.dirname, '..');
let dir;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'neuronook-site-'));
  process.chdir(dir);
  mkdirSync('src/assets', { recursive: true });
  mkdirSync('_site/assets', { recursive: true });
  writeFileSync('src/assets/site.css', 'a {\n  color:red;\n}\n');
});

afterEach(() => {
  process.chdir(repo);
  rmSync(dir, { recursive: true, force: true });
});

function site() {
  const hooks = {};
  const filters = {};
  configure({
    on: (name, hook) => { hooks[name] = hook; },
    addFilter: (name, filter) => { filters[name] = filter; },
    addPassthroughCopy() {},
  });
  return {
    build(assetPaths, incremental = false) {
      hooks['eleventy.before']({ incremental });
      const urls = assetPaths.map(filters.asset);
      hooks['eleventy.after']({ dir: { output: '_site' } });
      return urls;
    },
  };
}

const output = url => readFileSync(path.join('_site', url), 'utf8');

function minify(css) {
  writeFileSync('src/assets/site.css', css);
  site().build([]);
  return output('/assets/site.css');
}

test('asset filter rejects paths outside src/assets', () => {
  writeFileSync('src/secret.txt', 'private');
  for (const bad of ['/assets/../secret.txt', '/assets/a/../../secret.txt', '/assets//site.css', '/other/site.css']) {
    assert.throws(() => site().build([bad]), /plain \/assets\/ path/, bad);
  }
});

test('asset filter versions nested files and files without an extension', () => {
  mkdirSync('src/assets/games/new', { recursive: true });
  writeFileSync('src/assets/games/new/pipes.avif', 'pipes');
  writeFileSync('src/assets/LICENSE', 'license');
  const [nested, bare] = site().build(['/assets/games/new/pipes.avif', '/assets/LICENSE']);
  assert.match(nested, /^\/assets\/v\/games\/new\/pipes\.[0-9a-f]{8}\.avif$/);
  assert.match(bare, /^\/assets\/v\/LICENSE\.[0-9a-f]{8}$/);
  assert.equal(output(nested), 'pipes');
  assert.equal(output(bare), 'license');
});

test('CSS minifier keeps tokens apart when it drops a comment', () => {
  assert.equal(minify('@media screen and/*c*/(width>1px) { a { top:0; } }'), '@media screen and/**/(width>1px){a{top:0}}');
  assert.equal(minify('a/*c*/.b { top:0; }'), 'a/**/.b{top:0}');
  assert.equal(minify('a /*c*/ b { margin:1px/*c*/2px; }'), 'a b{margin:1px/**/2px}');
  assert.equal(minify('/* head */\na { /* x */ top:0; /* y */ }\n/* tail */'), 'a{top:0}');
});

test('CSS minifier keeps an empty custom property valid', () => {
  assert.equal(minify('a { --x: ; --y: /*c*/ ; color: red; }'), 'a{--x: ;--y: ;color:red}');
  assert.equal(minify('a { --x: }'), 'a{--x: }');
  assert.equal(minify('a { --x: !important; }'), 'a{--x: !important}');
});

test('CSS minifier leaves strings alone', () => {
  assert.equal(minify(`a::after { content:'/* ; */  x'; }`), `a::after{content:'/* ; */  x'}`);
});

test('site.css rewrites local font URLs to versioned /assets/v/ paths', () => {
  mkdirSync('src/assets/fonts', { recursive: true });
  writeFileSync('src/assets/fonts/demo.otf', 'font-bytes');
  writeFileSync('src/assets/site.css', `@font-face { src: url('/assets/fonts/demo.otf') format('opentype'); }\n`);
  const [cssUrl, fontUrl] = site().build(['/assets/site.css', '/assets/fonts/demo.otf']);
  assert.match(fontUrl, /^\/assets\/v\/fonts\/demo\.[0-9a-f]{8}\.otf$/);
  assert.equal(output(cssUrl), `@font-face{src:url('${fontUrl}') format('opentype')}`);
  assert.equal(output(fontUrl), 'font-bytes');
});

test('an incremental asset edit reaches pages that were not rendered again', () => {
  const watch = site();
  const [first] = watch.build(['/assets/site.css'], true);
  writeFileSync('src/assets/site.css', 'a {\n  color:blue;\n}\n');
  watch.build([], true);
  assert.equal(output(first), 'a{color:blue}');

  const [second] = watch.build(['/assets/site.css'], true);
  assert.notEqual(second, first);
  writeFileSync('src/assets/site.css', 'a {\n  color:green;\n}\n');
  watch.build([], true);
  assert.equal(output(first), 'a{color:green}');
  assert.equal(output(second), 'a{color:green}');
});

test('a full build keeps only the current versioned files', () => {
  const watch = site();
  const [first] = watch.build(['/assets/site.css']);
  writeFileSync('src/assets/site.css', 'a {\n  color:blue;\n}\n');
  const [second] = watch.build(['/assets/site.css']);
  assert.equal(output(second), 'a{color:blue}');
  assert(!existsSync(path.join('_site', first)));
});

test('check-site rejects protocol-relative addresses, inline styles and old app facts', () => {
  for (const name of ['src', 'functions', 'scripts', 'legacy', 'support', '_layouts', 'index.md', '_config.yml', 'package.json', 'eleventy.config.js', 'LICENSE']) {
    cpSync(path.join(repo, name), name, { recursive: true });
  }
  const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' });
  const build = node(path.join(repo, 'node_modules/@11ty/eleventy/cmd.cjs'), '--quiet');
  assert.equal(build.status, 0, build.stderr);
  const check = () => node('scripts/check-site.mjs');
  assert.equal(check().status, 0, check().stderr);

  const page = '_site/index.html';
  const html = readFileSync(page, 'utf8');
  const cases = [
    [html.replace('srcset="/assets/', 'srcset="//assets/'), /non-local srcset \/\/assets/],
    [html.replace(' 480w, /assets/', ' 480w, //assets/'), /non-local srcset \/\/assets/],
    [html.replace('<img src="/assets/', '<img src="//assets/'), /non-local link \/\/assets/],
    [html.replace('<main ', '<main style="color:red" '), /inline style attribute/],
    [html.replace('</main>', 'Needs iOS&nbsp;18.2 or later.</main>'), /"iOS 18\.2" does not match minimumOS/],
    [html.replace('</main>', 'Plus costs $3.99 a month.</main>'), /"\$3\.99 a month" does not match the Plus prices/],
    [html.replace('</main>', 'Plus costs $4.99 a year.</main>'), /"\$4\.99 a year" does not match the Plus prices/],
    [html.replace('</main>', 'Plus costs $3.99 per month.</main>'), /"\$3\.99 per month" does not match the Plus prices/],
    ...['The app is in English.', 'The app is only in English, for now.', 'Available in English only.', 'English only.'].map(text => [html.replace('</main>', `${text}</main>`), /language list does not match app\.json/]),
    [html.replace('</main>', 'In English, Spanish and Japanese.</main>'), /language list does not match app\.json/],
    [html.replace('</main>', 'NeuroNook: Mood Journal</main>'), /old App Store name/],
    [html.replace('</main>', 'Plus adds 27 more mini-games.</main>'), /"27 more mini-games" does not match miniGames/],
    [html.replace('</main>', 'It has 12 free mini-games.</main>'), /"12 free mini-games" does not match miniGames/],
    [html.replace('</main>', 'Coming in version 1.1.</main>'), /without a version number/],
    [html.replace('</main>', 'Open **Settings**.</main>'), /raw Markdown bold marks/],
    [html.replace('</main>', 'Email weskcode@duck.com.</main>'), /old contact email/],
  ];
  writeFileSync(page, html.replace('</main>', 'Plus costs $4.99 per month or $34.99/year.</main>'));
  assert.equal(check().status, 0, check().stderr);
  for (const [broken, message] of cases) {
    assert.notEqual(broken, html);
    writeFileSync(page, broken);
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }
});
