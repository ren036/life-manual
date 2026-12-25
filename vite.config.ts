import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import packageJson from './package.json';

const deployedAt = new Date().toISOString();
function currentCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return process.env.GITHUB_SHA?.slice(0, 7) || '';
  }
}
const commit = currentCommit();

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'emit-deployment-version',
      // Keep deployment-specific values in the versioned shell, out of the hashed JS graph.
      transformIndexHtml() {
        const values = {
          __APP_VERSION__: packageJson.version,
          __BUILD_COMMIT__: commit,
          __DEPLOYED_AT__: deployedAt,
          __APP_CHANGELOG__: readFileSync('CHANGELOG.md', 'utf8'),
        };
        return [
          {
            tag: 'script',
            injectTo: 'head',
            attrs: { 'data-build': deployedAt },
            children: Object.entries(values)
              .map(
                ([key, value]) =>
                  `const ${key}=${JSON.stringify(value).replaceAll('<', '\\u003c')};`,
              )
              .join('\n'),
          },
        ];
      },
      // Measure files after Vite has rewritten preload links and finalized CSS.
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          // Serve the same local character maps and fonts as in dev. No CDN is needed.
          const pdfFiles: string[] = [];
          for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
            const base = join('node_modules', 'pdfjs-dist', folder);
            for (const file of readdirSync(base)) {
              pdfFiles.push('/pdf/' + folder + '/' + file);
              this.emitFile({
                type: 'asset',
                fileName: 'pdf/' + folder + '/' + file,
                source: readFileSync(join(base, file)),
              });
            }
          }
          this.emitFile({
            type: 'asset',
            fileName: 'pdf/LICENSE',
            source: readFileSync('node_modules/pdfjs-dist/LICENSE'),
          });
          const photos = readdirSync('public/gallery')
            .filter((name) => name.endsWith('.webp'))
            .map((name) => '/gallery/' + name);
          this.emitFile({
            type: 'asset',
            fileName: 'gallery-assets.json',
            source: JSON.stringify(photos),
          });
          const reader = Object.values(bundle)
            .filter(
              (entry) =>
                entry.fileName.includes('pdf.worker') ||
                (entry.type === 'chunk' && entry.facadeModuleId?.includes('pdfjs-dist')),
            )
            .map((entry) => '/' + entry.fileName);
          this.emitFile({
            type: 'asset',
            fileName: 'reader-assets.json',
            source: JSON.stringify(reader),
          });
          const ocr = Object.values(bundle)
            .filter(
              (entry) =>
                entry.type === 'chunk' &&
                entry.moduleIds.some((id) => id.includes('/tesseract.js/')),
            )
            .map((entry) => '/' + entry.fileName);
          for (const dir of ['ocr', 'ocr/core', 'ocr/lang']) {
            for (const file of readdirSync('public/' + dir, { withFileTypes: true })) {
              if (file.isFile()) ocr.push('/' + dir + '/' + file.name);
            }
          }
          // Cache code for the on-demand photo screens without executing it on the home page.
          const deferred = new Set<string>();
          function includeChunk(file: string) {
            const part = bundle[file];
            if (!part || part.type !== 'chunk' || deferred.has('/' + file)) return;
            deferred.add('/' + file);
            for (const dependency of part.imports) includeChunk(dependency);
          }
          for (const part of Object.values(bundle)) {
            if (
              part.type === 'chunk' &&
              part.moduleIds.some((id) => /\/(PhotoPage|PhotoSession|PhotoCache)\.tsx$/.test(id))
            )
              includeChunk(part.fileName);
          }
          const entry = Object.values(bundle).find(
            (entry) => entry.type === 'chunk' && entry.isEntry,
          );
          if (!entry || !reader.length || !ocr.some((path) => path.startsWith('/assets/')))
            throw Error('缺少离线资源入口');
          const icons = readdirSync('public/icons')
            .filter((name) => name.endsWith('.png'))
            .map((name) => '/icons/' + name);
          const extras = [
            ...icons,
            '/manifest.webmanifest',
            ...readdirSync('public/studio')
              .filter((name) => name.endsWith('.webp'))
              .map((name) => '/studio/' + name),
          ];
          this.emitFile({
            type: 'asset',
            fileName: 'offline-assets.json',
            source: JSON.stringify({
              version: deployedAt,
              versionedShell: true,
              entry: '/' + entry.fileName,
              // Fetch exposes decoded chunks, so compare with the uncompressed build sizes.
              sizes: Object.fromEntries(
                Object.values(bundle)
                  .filter(({ fileName }) => /^assets\/.*\.(js|css)$/.test(fileName))
                  .map((file) => [
                    '/' + file.fileName,
                    Buffer.byteLength(file.type === 'chunk' ? file.code : file.source),
                  ]),
              ),
              icons,
              fingerprints: Object.fromEntries(
                extras.map((path) => [
                  path,
                  createHash('sha256')
                    .update(readFileSync('public' + path))
                    .digest('hex'),
                ]),
              ),
              deferred: [...deferred],
              reader,
              pdf: [...reader, ...pdfFiles],
              ocr,
            }),
          });
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({ version: packageJson.version, commit, deployedAt }),
          });
        },
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('Collection.json')) return 'photo-index';
          // Keep the database and backup codecs reusable across UI-only releases.
          if (id.includes('/src/storage/')) return 'storage';
          if (id.includes('node_modules/@mantine')) return 'mantine';
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler'))
            return 'react-vendor';
        },
      },
    },
  },
});
