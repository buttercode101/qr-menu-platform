// Keeps the bundled pdf.js worker in /public in sync with pdfjs-dist after installs.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const src = join(process.cwd(), 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const dest = join(process.cwd(), 'public', 'pdf.worker.min.mjs');
if (existsSync(src)) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  console.log('Copied pdf.worker.min.mjs to public/');
}
