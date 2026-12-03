import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const themePath = path.resolve(__dirname, '../docs/design/tailwind.theme.js');
const themeSource = fs.readFileSync(themePath, 'utf8');
const themeModule = { exports: {} };
new Function('module', 'exports', themeSource)(themeModule, themeModule.exports);
const designTheme = themeModule.exports;

export default {
  content: [
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, 'src/**/*.{js,jsx}')
  ],
  theme: {
    extend: designTheme
  },
  plugins: []
};
