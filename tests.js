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

// escudo contra vazamento (v1.6): deformações típicas de OCR têm de ser sinalizadas
function vazamentos(texto) {
  const r = E.anonymize([{ name: 'teste.txt', text: texto }], {});
  return r.leaks || [];
}
function sinaliza(texto, trecho, nome) {
  const l = vazamentos(texto);
  if (l.some(x => x.value.toLowerCase().includes(trecho.toLowerCase()))) console.log('ok:', nome);
  else { falhas++; console.log('FALHOU:', nome, '=>', JSON.stringify(l)); }
}
sinaliza('Contato: joao.exemplo&gmail.com para retorno.', 'joao.exemplo&gmail.com', 'escudo: e-mail com &');
sinaliza('Contato: joao.exemploOgmail.com para retorno.', 'joao.exemploOgmail.com', 'escudo: e-mail com O no lugar do @');
sinaliza('O autor, CPF 529.982.247:25, compareceu.', '529.982.247:25', 'escudo: CPF com dois-pontos');
sinaliza('Escritório | Rua Exemplo, Cidade, CEP: 45.560-00.\nTexto do meio.\nEscritório | Rua Exemplo, Cidade, CEP: 45.560-00.', '45.560-00', 'escudo: CEP parcial em rodapé repetido');
sinaliza('Autos nº 0001203:93.2026.5.06.0001 em tramitação.', '0001203:93.2026.5.06.0001', 'escudo: processo com dois-pontos');
sinaliza('Decisão (ID 583222261) juntada aos autos.', '583222261', 'escudo: ID do PJe');
sinaliza('Assina o advogado, OhB/BA nº 78.559.', '78.559', 'escudo: OAB deformada');
sinaliza('WhatsApp (73) 99999:1234 para contato.', '99999:1234', 'escudo: telefone com dois-pontos');
sinaliza('A autora Maria Clara Souza ajuizou a ação. No índice consta sousa, maria clara.', 'sousa', 'escudo: sobrenome conhecido visível com uma letra trocada');

sinaliza('Agravo nº 8009394* >\n11.2022.8.05.0000 em tramitação.', '8009394', 'escudo: processo quebrado em linhas');
sinaliza('Guia DAM nº 571419 emitida e ocorrência nº 00674318/2026 registrada.', '571419', 'escudo: DAM visível');
sinaliza('Inscrição 01.01.700.0911.001 do imóvel.', '01.01.700.0911.001', 'escudo: inscrição imobiliária visível');
sinaliza('Notas de compra do material\nlinha da tabela deformada pelo OCR\n3400,00', '3400,00', 'escudo: valor sem R$ visível');
const limpo = vazamentos('A parte autora pede a procedência do pedido, com base nos documentos juntados e na prova testemunhal produzida em audiência.');
if (!limpo.length) console.log('ok: escudo sem falso alerta em texto limpo');
else { falhas++; console.log('FALHOU: escudo com falso alerta =>', JSON.stringify(limpo)); }

console.log(falhas ? `\n${falhas} teste(s) falharam` : '\nTodos os testes passaram');
process.exit(falhas ? 1 : 0);
