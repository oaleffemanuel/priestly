const fs = require('fs');
const path = require('path');

const buildDir = path.resolve(__dirname, '..', 'build');
const indexPath = path.join(buildDir, 'index.html');
const notFoundPath = path.join(buildDir, '404.html');

if (!fs.existsSync(indexPath)) {
  console.error('index.html não encontrado em build/. Rode npm run build primeiro.');
  process.exit(1);
}

fs.copyFileSync(indexPath, notFoundPath);
console.log('Criado build/404.html para fallback de SPA no GitHub Pages.');
