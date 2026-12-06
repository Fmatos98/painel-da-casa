# Painel da Casa

App pessoal de finanças, metas, viagens e agenda da semana.
Feito com HTML, CSS e JavaScript puro, sem nada para instalar.

## Como os arquivos se organizam

| Arquivo | O que faz |
|---|---|
| `index.html` | O esqueleto da página: menu, área do conteúdo e a janela de formulário |
| `css/style.css` | Toda a aparência. As cores ficam em variáveis no topo |
| `js/util.js` | Funções pequenas: formatar dinheiro, lidar com datas |
| `js/dados.js` | Lê, salva e consulta os dados. **Único arquivo que sabe onde os dados ficam** |
| `js/telas.js` | Monta o HTML de cada tela (Início, Finanças, Metas, Viagens, Semana, Ajustes) |
| `js/app.js` | Responde aos cliques, abre formulários, troca de tela |

O caminho de um clique: botão com `data-acao="pagarConta"` → `app.js` encontra
`Acoes.pagarConta` → ela muda os dados com `Dados` → chama `render()` → `telas.js`
desenha a tela de novo com os dados atualizados.

## Onde os dados ficam

Por enquanto, no `localStorage` do navegador. Isso significa:
- cada navegador tem os próprios dados (o do celular não vê o do notebook);
- limpar os dados do navegador apaga tudo. Use **Ajustes → Baixar backup**.

## Próximas fases

1. **Fase 1 (feita):** app funcionando no notebook.
2. **Fase 2:** publicar de graça no GitHub Pages, virar "app" instalável no celular
   e abrir sozinho quando o Windows liga.
3. **Fase 3:** dados na nuvem (Supabase, gratuito) para vocês dois usarem
   no notebook e no celular, com login. Só o `dados.js` muda.
4. **Fase 4:** gráficos de evolução mês a mês, importar extrato do banco.

## Exercícios para aprender mexendo

- Troque a cor `--azul` em `style.css` e veja o app mudar.
- Adicione um campo "quem pagou" nos gastos (`formLancamento` em `app.js`).
- Crie um cartão novo na tela Início, por exemplo "maior gasto do mês".
