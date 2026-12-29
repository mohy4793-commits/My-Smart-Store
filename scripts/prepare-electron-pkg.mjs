import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkgPath = path.join(rootDir, 'package.json');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.main = 'electron/main.cjs';
pkg.build = {
  appId: 'com.mysmartstore.desktop',
  productName: 'My-Smart-Store',
  asar: false,
  directories: {
    output: 'release-dist',
    buildResources: 'build',
  },
  files: [
    'electron/**/*',
    'server/**/*',
    'dist/**/*',
    'build/icon.png',
    'package.json',
    'node_modules/**/*',
    '!node_modules/electron/**/*',
    '!node_modules/electron-builder/**/*',
    '!node_modules/vite/**/*',
    '!node_modules/typescript/**/*',
    '!node_modules/@types/**/*',
    '!node_modules/tailwindcss/**/*',
    '!node_modules/@tailwindcss/**/*',
  ],
  win: {
    icon: 'build/icon.png',
    target: [{ target: 'portable', arch: ['x64'] }],
  },
  portable: {
    artifactName: 'My-Smart-Store-Windows.exe',
  },
};

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2), 'utf8');
console.log('Prepared package.json for Electron Windows portable build.');
