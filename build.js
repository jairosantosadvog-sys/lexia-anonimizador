// Monta o index.html final substituindo o motor e a interface pelos fontes
// engine.js e app.js, mantendo as bibliotecas embutidas e o CSP.
// Uso: node build.js
const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');
const engine = fs.readFileSync('engine.js', 'utf8');
const app = fs.readFileSync('app.js', 'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
if (scripts.length < 5) { console.error('Estrutura inesperada: scripts não encontrados'); process.exit(1); }
// substitui de trás para frente para não invalidar os índices
const troca = (idx, novo) => {
  const m = scripts[idx];
  const ini = m.index + m[0].indexOf(m[1]);
  html = html.slice(0, ini) + novo + html.slice(ini + m[1].length);
};
troca(4, app);
troca(3, engine);
fs.writeFileSync('index.html', html);
console.log('index.html montado:', html.length, 'bytes');
