import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildJsonLdGraph } from './src/_data/jsonLd.js';

function minifyCss(source) {
  let out = '';
  let quote = '';
  let i = 0;
  const trimAround = new Set(['{', '}', ';', ',']);
  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += source[++i];
      } else if (ch === quote) {
        quote = '';
      }
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 2;
      const prev = out[out.length - 1] || '';
      const next = source[i] || '';
      if (/[\w%-]/.test(prev) && /[\w%-]/.test(next)) {
        out += ' ';
      }
      continue;
    }
    if (/\s/.test(ch)) {
      while (i < source.length && /\s/.test(source[i])) i++;
      const prev = out[out.length - 1] || '';
      const next = source[i] || '';
      if (!prev || !next || trimAround.has(prev) || trimAround.has(next) || prev === ':') {
        continue;
      }
      out += ' ';
      continue;
    }
    if (ch === '}' && out[out.length - 1] === ';') {
      out = out.slice(0, -1);
    }
    out += ch;
    i++;
  }
  return out.trim();
}

export default function (eleventyConfig) {
  const assetCache = new Map();
  let minifiedSiteCss = null;
  let isIncremental = false;

  eleventyConfig.on('eleventy.before', ({ incremental } = {}) => {
    isIncremental = Boolean(incremental);
    assetCache.clear();
    minifiedSiteCss = null;
  });

  eleventyConfig.on('eleventy.after', ({ dir }) => {
    const outputDir = dir?.output || '_site';
    const versionedDir = path.join(outputDir, 'assets', 'v');
    if (!isIncremental && assetCache.size > 0) {
      rmSync(versionedDir, { recursive: true, force: true });
    }
    mkdirSync(versionedDir, { recursive: true });
    for (const { fileName, buffer } of assetCache.values()) {
      writeFileSync(path.join(versionedDir, fileName), buffer);
    }
    const cssBuffer = minifiedSiteCss ?? Buffer.from(
      minifyCss(readFileSync(path.join('src', 'assets', 'site.css'), 'utf8')),
      'utf8'
    );
    writeFileSync(path.join(outputDir, 'assets', 'site.css'), cssBuffer);
  });

  eleventyConfig.addFilter('asset', assetPath => {
    if (!assetPath.startsWith('/assets/')) {
      throw new Error(`asset filter expects a /assets/ path, got: ${assetPath}`);
    }
    const existing = assetCache.get(assetPath);
    if (existing) return existing.url;

    const rel = assetPath.slice('/assets/'.length);
    const diskPath = path.join('src', 'assets', rel);
    let buffer = readFileSync(diskPath);
    if (rel === 'site.css') {
      buffer = Buffer.from(minifyCss(buffer.toString('utf8')), 'utf8');
      minifiedSiteCss = buffer;
    }
    const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 8);
    const ext = path.extname(rel);
    const stem = rel.slice(0, -ext.length);
    const fileName = `${stem}.${hash}${ext}`;
    const url = `/assets/v/${fileName}`;
    assetCache.set(assetPath, { url, fileName, buffer });
    return url;
  });

  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });
  eleventyConfig.addPassthroughCopy({ 'src/_headers': '_headers' });
  eleventyConfig.addPassthroughCopy({ 'src/.well-known': '.well-known' });
  eleventyConfig.addFilter('rssDate', value => new Date(value).toUTCString());
  eleventyConfig.addFilter('isoDate', value => new Date(value).toISOString());
  eleventyConfig.addFilter('ymdDate', value => new Date(value).toISOString().slice(0, 10));
  eleventyConfig.addFilter('dateLabel', value => new Intl.DateTimeFormat('en', {
    dateStyle: 'long', timeZone: 'UTC'
  }).format(new Date(value)));
  eleventyConfig.addFilter('safeJsonLd', value =>
    JSON.stringify(buildJsonLdGraph(value)).replace(/</g, '\\u003c')
  );
  return { dir: { input: 'src', output: '_site' }, markdownTemplateEngine: 'njk' };
}
