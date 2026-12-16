import fs from 'node:fs/promises';
import path from 'node:path';
import { minify as minifyJs } from 'terser';
import JavaScriptObfuscator from 'javascript-obfuscator';
import CleanCSS from 'clean-css';
import { minify as minifyHtml } from 'html-minifier-terser';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

const HTML_FILES = [
  'index.html',
  'staff.html',
  'register.html',
  'staff_register.html',
  'dashboard.html',
];

// Obfuscate main app scripts while preserving globals shared across files
const OBFUSCATE_JS = new Set(['app.js', 'auth.js', 'common.js']);
// Minify only (keep SW & config clean and predictable)
const MINIFY_ONLY_JS = new Set(['config.js', 'sw.js']);

const STATIC_ASSETS = [
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'icon.svg',
  'logo.svg',
  '_headers',
];

async function build() {
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  const stats = [];

  // 1. HTML files
  for (const file of HTML_FILES) {
    const src = await fs.readFile(path.join(ROOT, file), 'utf8');
    const out = await minifyHtml(src, {
      collapseWhitespace: true,
      removeComments: true,
      minifyCSS: true,
      minifyJS: true,
    });
    await fs.writeFile(path.join(DIST, file), out, 'utf8');
    stats.push({ file, inBytes: Buffer.byteLength(src), outBytes: Buffer.byteLength(out) });
  }

  // 2. CSS
  {
    const src = await fs.readFile(path.join(ROOT, 'style.css'), 'utf8');
    const res = new CleanCSS({ level: 2 }).minify(src);
    if (res.errors.length) {
      throw new Error('CSS minify error: ' + res.errors.join('; '));
    }
    await fs.writeFile(path.join(DIST, 'style.css'), res.styles, 'utf8');
    stats.push({ file: 'style.css', inBytes: Buffer.byteLength(src), outBytes: Buffer.byteLength(res.styles) });
  }

  // 3. JavaScript (strip console logs, minify, and obfuscate selected files)
  for (const file of [...OBFUSCATE_JS, ...MINIFY_ONLY_JS]) {
    const src = await fs.readFile(path.join(ROOT, file), 'utf8');
    const min = await minifyJs(src, {
      compress: {
        drop_console: true,
        drop_debugger: true,
        passes: 2,
      },
      mangle: false,
      format: { comments: false },
    });
    if (!min.code) throw new Error(`Terser failed on ${file}`);

    let finalCode = min.code;
    if (OBFUSCATE_JS.has(file)) {
      const obf = JavaScriptObfuscator.obfuscate(min.code, {
        compact: true,
        controlFlowFlattening: false,
        deadCodeInjection: false,
        debugProtection: false,
        selfDefending: false,
        identifierNamesGenerator: 'hexadecimal',
        renameGlobals: false,
        renameProperties: false,
        transformObjectKeys: false,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.75,
        splitStrings: false,
        unicodeEscapeSequence: false,
      });
      finalCode = obf.getObfuscatedCode();
    }

    await fs.writeFile(path.join(DIST, file), finalCode, 'utf8');
    stats.push({ file, inBytes: Buffer.byteLength(src), outBytes: Buffer.byteLength(finalCode) });
  }

  // 4. Static assets & Cloudflare _headers
  for (const file of STATIC_ASSETS) {
    const srcPath = path.join(ROOT, file);
    const buf = await fs.readFile(srcPath);
    await fs.writeFile(path.join(DIST, file), buf);
    stats.push({ file, inBytes: buf.length, outBytes: buf.length });
  }

  console.log('Build complete -> dist/');
  for (const s of stats) {
    const pct = s.inBytes ? Math.round(((s.outBytes - s.inBytes) / s.inBytes) * 100) : 0;
    console.log(`  ${s.file.padEnd(20)} ${String(s.inBytes).padStart(8)} B -> ${String(s.outBytes).padStart(8)} B (${pct >= 0 ? '+' : ''}${pct}%)`);
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
