import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

const distDir = path.resolve('dist');
fs.mkdirSync(distDir, { recursive: true });

await Promise.all([
  // Extension host bundle (Node / CommonJS for VS Code)
  esbuild.build({
    entryPoints: ['src/extension/extension.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['vscode'],
    outfile: 'dist/extension.js',
    minify: true,
    sourcemap: false,
  }),
  // Webview bundle (Browser / IIFE)
  esbuild.build({
    entryPoints: ['src/webview/app.ts'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    outfile: 'dist/webview.js',
    minify: true,
    sourcemap: false,
  }),
  // Domain bundle for Node unit tests (ESM)
  esbuild.build({
    entryPoints: ['src/domain/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: 'dist/domain.mjs',
    sourcemap: false,
  }),
  // Extension helpers bundle for Node unit tests (ESM, no vscode import)
  esbuild.build({
    entryPoints: ['src/extension/messages.ts', 'src/extension/webviewHtml.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outdir: 'dist/ext-test',
    outExtension: { '.js': '.mjs' },
    sourcemap: false,
  }),
]);

// Copy static webview assets
fs.copyFileSync('src/webview/styles.css', path.join(distDir, 'styles.css'));
fs.copyFileSync('src/webview/icons.svg', path.join(distDir, 'icons.svg'));

console.log('Build complete.');
