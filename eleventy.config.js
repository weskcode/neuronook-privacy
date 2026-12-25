import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildJsonLdGraph } from './src/_data/jsonLd.js';
import site from './src/_data/site.json' with { type: 'json' };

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
    if (/\s/.test(ch) || source.startsWith('/*', i)) {
      let hasSpace = false;
      while (i < source.length) {
        if (/\s/.test(source[i])) {
          hasSpace = true;
          i++;
        } else if (source.startsWith('/*', i)) {
          const end = source.indexOf('*/', i + 2);
          i = end === -1 ? source.length : end + 2;
        } else {
          break;
        }
      }
      const prev = out[out.length - 1] || '';
      const next = source[i] || '';
      if (!prev || !next) continue;
      if (hasSpace && prev === ':') {
        // `--x: ;` is a valid empty value; `--x:;` is not in older browsers.
        if (/[;}!]/.test(next)) out += ' ';
        continue;
      }
      if (trimAround.has(prev) || trimAround.has(next)) continue;
      // An empty comment separates tokens without adding a descendant combinator.
      out += hasSpace ? ' ' : '/**/';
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
  const linkedFiles = new Map();
  let isIncremental = false;

  function readAsset(rel) {
    const buffer = readFileSync(path.join('src', 'assets', rel));
    if (path.extname(rel) !== '.css') return buffer;
    const rewritten = buffer.toString('utf8').replace(
      /url\((['"]?)(\/assets\/(?!v\/)[^)'"]+)\1\)/g,
      (match, quote, assetPath) => `url(${quote}${versionAsset(assetPath)}${quote})`
    );
    return Buffer.from(minifyCss(rewritten), 'utf8');
  }

  function versionAsset(assetPath) {
    if (!assetPath.startsWith('/assets/') || path.posix.normalize(assetPath) !== assetPath) {
      throw new Error(`asset filter expects a plain /assets/ path, got: ${assetPath}`);
    }
    const existing = assetCache.get(assetPath);
    if (existing) return existing.url;

    const rel = assetPath.slice('/assets/'.length);
    const buffer = readAsset(rel);
    const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 8);
    const ext = path.extname(rel);
    const stem = rel.slice(0, rel.length - ext.length);
    const fileName = `${stem}.${hash}${ext}`;
    const url = `/assets/v/${fileName}`;
    assetCache.set(assetPath, { url, fileName, buffer });
    if (!linkedFiles.has(rel)) linkedFiles.set(rel, new Set());
    linkedFiles.get(rel).add(fileName);
    return url;
  }

  eleventyConfig.on('eleventy.before', ({ incremental } = {}) => {
    isIncremental = Boolean(incremental);
    assetCache.clear();
    if (!isIncremental) linkedFiles.clear();
  });

  eleventyConfig.on('eleventy.after', ({ dir }) => {
    const outputDir = dir?.output || '_site';
    const versionedDir = path.join(outputDir, 'assets', 'v');
    const siteCssBuffer = readAsset('site.css');
    if (!isIncremental && assetCache.size > 0) {
      rmSync(versionedDir, { recursive: true, force: true });
    }
    const writeVersioned = (fileName, buffer) => {
      const file = path.join(versionedDir, fileName);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, buffer);
    };
    for (const { fileName, buffer } of assetCache.values()) {
      writeVersioned(fileName, buffer);
    }
    if (isIncremental) {
      // Eleventy skips every page when a copied asset changes, so refresh the files those pages already link to.
      for (const [rel, fileNames] of linkedFiles) {
        if (!existsSync(path.join('src', 'assets', rel))) continue;
        const buffer = readAsset(rel);
        for (const fileName of fileNames) writeVersioned(fileName, buffer);
      }
    }
    writeFileSync(path.join(outputDir, 'assets', 'site.css'), siteCssBuffer);
  });

  eleventyConfig.addFilter('asset', versionAsset);

  // The notes named in `related`, or the three notes after this one, so every note gets links.
  eleventyConfig.addFilter('readNext', (posts, url, related) => {
    if (related) {
      return related.map(slug => {
        const post = posts.find(item => item.fileSlug === slug);
        if (!post || post.url === url) throw new Error(`${url}: \`related\` needs the file name of another note, got: ${slug}`);
        return post;
      });
    }
    const here = posts.findIndex(post => post.url === url);
    return [1, 2, 3].map(step => posts[(here + step) % posts.length]);
  });

  // App Store Connect reports a campaign (`ct`) only when the provider token (`pt`) is also there.
  eleventyConfig.addFilter('storeLink', campaign => {
    if (!/^[a-z0-9-]{1,30}$/.test(campaign || '')) throw new Error(`App Store link needs a campaign name in \`ct\`, got: ${campaign}`);
    const provider = site.appStoreProvider ? `pt=${site.appStoreProvider}&` : '';
    return `${site.appStoreUrl}?${provider}ct=${campaign}&mt=8`;
  });

  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });
  eleventyConfig.addPassthroughCopy({ 'src/_headers': '_headers' });
  eleventyConfig.addPassthroughCopy({ 'src/_routes.json': '_routes.json' });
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
