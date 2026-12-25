# LexIA Anonimizador

Ferramenta gratuita para advogados usarem inteligência artificial sem expor dados de clientes.

O programa troca dados pessoais por marcadores (`[PESSOA_1]`, `[CPF_1]`…) para você poder enviar o texto à IA, e depois devolve os dados reais à resposta da IA.

## Privacidade

Tudo roda no seu navegador. Nenhum documento é enviado para a internet: a página tem uma política de segurança (CSP) que bloqueia conexões de rede. As chaves de restauração e as preferências ficam apenas no seu navegador e nos arquivos que você baixar.

Nunca envie a chave de restauração à IA nem a compartilhe: ela liga cada marcador ao dado real.

## Como usar

1. **Anonimizar:** arraste PDF, Word (.docx), RTF ou TXT (vários arquivos do mesmo caso podem ir juntos) ou cole um texto. Marque o que deve ser ocultado e clique em ANONIMIZAR.
2. **Revise:** o escudo contra vazamento faz uma segunda varredura e sinaliza possíveis vazamentos deformados por OCR (e-mail com `@` trocado, CPF/CEP/processo com separador errado, nome conhecido em outra forma, cabeçalho/rodapé repetido), com botões Ocultar/Manter e aviso ao copiar/baixar sem revisar. Se algo escapou, selecione o trecho e clique em "Ocultar seleção"; se algo foi ocultado sem necessidade, clique no marcador e em "Não ocultar este marcador".
3. **Copie** o texto anonimizado, cole na IA e peça para manter os marcadores entre colchetes.
4. **Restaurar:** cole a resposta da IA, confira a chave e clique em RESTAURAR. Os dados reais voltam destacados; marcadores alterados pela IA são sinalizados.

## Limites

- PDF digitalizado é detectado antes da espera longa. O LexIA avisa, mostra o progresso página por página, permite cancelar e oferece OCR local em português no próprio computador ou o caminho gratuito pelo NAPS2, salvando uma cópia pesquisável. Não envie documento de cliente para site de OCR online. OCR pode trocar letras: confira nomes, CPF, números e datas.

## Histórico

- **1.6.2 (25/12/2026):** OAB colada ou com espaço, CPF parcial do PJe, número do documento e ID quebrado em tabela ocultados direto.
- **1.6.1 (24/12/2026):** painel mais enxuto — Ocultar esconde todas as variações do dado (minúsculas, acento, erro de OCR, número quebrado), menos falso positivo de palavra comum e cópia bloqueada enquanto sobrar vazamento real.
- **1.6.0 (23/12/2026):** escudo contra vazamento — segunda varredura após anonimizar, painel de possíveis vazamentos com Ocultar/Manter e trava de saída ao copiar/baixar sem revisar.
- **1.5.0 (23/12/2026):** diagnóstico de PDF digitalizado sem texto, aviso antes do OCR, progresso por página, cancelamento da leitura e orientação para OCR local ou NAPS2.
- **1.4.1:** OCR local em português para PDF digitalizado.
- Word antigo (.doc) deve ser salvo como .docx; PDF com senha precisa ter a senha removida.
- Nenhum programa garante 100%: confira todos os dados antes de enviar o texto à IA e antes de usar o texto restaurado. A conferência e o uso do resultado são de responsabilidade exclusiva do advogado.

## Desenvolvimento

- `engine.js` — motor de detecção e restauração (100% local, sem rede).
- `app.js` — interface.
- `tests.js` — testes do motor com dados fictícios: `node tests.js`.
- `build.js` — monta o `index.html` final de arquivo único a partir das fontes: `node build.js`.
- `index.html` — página principal; `ocr/` — arquivos locais do OCR em português, carregados só quando um PDF digitalizado é aberto.

Autor: Dr. Jairo Santos · OAB/BA 78.559 · Ubatã e região · atendimento online.
