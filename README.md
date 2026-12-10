# Controlo Despesas HOME

Dashboard das despesas da Moradia Paulo & Teresa, gerada a partir da folha Google Sheets «Controlo Despesas HOME».

- `public/index.html` é a página servida pelo Vercel. Os dados estão cifrados (AES-256-GCM); só abrem com a palavra-passe.
- `tools/update.py` gera a página a partir de uma exportação `.xlsx` da folha: `DASH_PW=... python3 tools/update.py home.xlsx`.
- `tools/page.tpl.html` é o modelo da dashboard (sem dados); `tools/lock.html` é o ecrã de palavra-passe.

- `public/widget.json` é um resumo cifrado com a mesma palavra-passe (totais e pagamentos pendentes), lido pelo widget do iPhone.
- `widget/despesas-home.js` é o widget para a app Scriptable (iOS): ver «Widget do iPhone» abaixo.

Uma tarefa agendada atualiza `public/index.html` e `public/widget.json` todos os dias. Nunca fazer commit de dados em claro (`build/`, `.xlsx`).

## Reclassificação

O Paulo continua a escrever na folha as descrições e entidades no formato antigo («Ferro», «Cobertura», «MBrum Gouveia»…). A tarefa diária converte-as na classificação atual:

- `tools/classificacao.py` tem as regras (descrição antiga → capítulo do mapa de quantidades; nomes de entidades uniformizados).
- `python3 tools/reclassificar.py home.xlsx` lista as células B/C a reescrever na folha (o que a tarefa aplica com o conector Google Sheets), os avisos (descrições desconhecidas, faturas de cobertura ≥ 2000 € classificadas como telha) e os duplicados novos. Não escreve nada.
- `tools/update.py` aplica as mesmas regras ao gerar a dashboard, para a página ficar certa mesmo que a escrita na folha falhe.
- `tools/duplicados_aceites.json` guarda só impressões digitais (sem dados em claro) das repetições legítimas já conhecidas.

## Widget do iPhone

`widget/despesas-home.js` corre na app gratuita Scriptable. Lê `public/widget.json`, decifra-o no próprio iPhone com a palavra-passe da dashboard (guardada no Porta-chaves do iPhone) e mostra o investimento, o pago, o por pagar, o total vencido e o próximo pagamento a vencer. Tamanhos pequeno, médio e grande; tocar abre a dashboard. Se faltar ligação, mostra a última cópia guardada e avisa.
