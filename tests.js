// Testes do motor do LexIA Anonimizador com dados 100% fictícios.
// Uso: node tests.js
const E = require('./engine.js');
let falhas = 0;
function anonimizado(texto, opcoes) {
  const r = E.anonymize([{ name: 'teste.txt', text: texto }], opcoes || {});
  return r.docs[0].segments.map(s => s.t).join('');
}
function naoContem(texto, trecho, nome) {
  const out = anonimizado(texto);
  if (out.toLowerCase().includes(trecho.toLowerCase())) {
    falhas++; console.log('FALHOU:', nome, '=>', out);
  } else console.log('ok:', nome);
}
naoContem('O autor joão pedro silva, CPF 529.982.247-25, compareceu.', 'joão pedro silva', 'nome em minúsculas');
naoContem('O autor joão pedro silva, CPF 529.982.247-25, compareceu.', '529.982.247-25', 'CPF');
naoContem('A ré Maria Clara Souza, CNPJ 11.222.333/0001-81.', 'Maria Clara Souza', 'nome capitalizado');
naoContem('A ré Maria Clara Souza, CNPJ 11.222.333/0001-81.', '11.222.333/0001-81', 'CNPJ');
naoContem('O cliente, conhecido como zé do bar, mora no centro.', 'zé do bar', 'apelido em minúsculas');
naoContem('A empresa padaria do joão ltda fica na avenida brasil, 500.', 'padaria do joão', 'empresa em minúsculas');
naoContem('Residente na Rua das Flores, 123, CEP 45550-000.', 'Rua das Flores', 'endereço');
naoContem('Telefone (73) 99999-1234 e e-mail joao.exemplo@teste.com.', '99999-1234', 'telefone');
naoContem('Telefone (73) 99999-1234 e e-mail joao.exemplo@teste.com.', 'joao.exemplo@teste.com', 'e-mail');
naoContem('Processo 0001203-93.2026.5.06.0001, OAB/BA 78.559.', '0001203-93.2026.5.06.0001', 'número CNJ');
naoContem('Placa ABC1D23 e valor R$ 10.000,00.', 'ABC1D23', 'placa');
// restauração: marcador volta ao dado real; marcador alterado é sinalizado
const r = E.anonymize([{ name: 't', text: 'O autor joão pedro silva compareceu.' }], {});
const volta = E.restore('Segundo [PESSOA_1], os fatos ocorreram. E [PESSOA_9] não existe.', r.map);
const textoVolta = volta.segments.map(s => s.t).join('');
if (!textoVolta.includes('joão pedro silva')) { falhas++; console.log('FALHOU: restauração =>', textoVolta); }
else console.log('ok: restauração');
if (!volta.unknown.length) { falhas++; console.log('FALHOU: marcador desconhecido não sinalizado'); }
else console.log('ok: marcador desconhecido sinalizado');
console.log(falhas ? `\n${falhas} teste(s) falharam` : '\nTodos os testes passaram');
process.exit(falhas ? 1 : 0);
