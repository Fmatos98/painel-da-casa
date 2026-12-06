# Painel da Casa

App pessoal de finanças, metas, viagens e agenda da semana.
Feito com HTML, CSS e JavaScript puro, sem nada para instalar.

## Como os arquivos se organizam

| Arquivo | O que faz |
|---|---|
| `index.html` | O esqueleto da página: menu, área do conteúdo e a janela de formulário |
| `css/style.css` | Toda a aparência. As cores ficam em variáveis no topo |
| `js/config.js` | Endereço do banco na nuvem (Supabase) e a chave pública |
| `js/util.js` | Funções pequenas: formatar dinheiro, lidar com datas |
| `js/dados.js` | Lê, salva e consulta os dados na nuvem, com tempo real. **Único arquivo que fala com o banco** |
| `supabase/schema.sql` | Tabelas e regras de segurança do banco (rodado uma vez no Supabase) |
| `sw.js` | Deixa o app instalável e abrindo sem internet |
| `js/telas.js` | Monta o HTML de cada tela (Início, Finanças, Metas, Viagens, Semana, Ajustes) |
| `js/app.js` | Responde aos cliques, abre formulários, troca de tela |

O caminho de um clique: botão com `data-acao="pagarConta"` → `app.js` encontra
`Acoes.pagarConta` → ela muda os dados com `Dados` → chama `render()` → `telas.js`
desenha a tela de novo com os dados atualizados.

## Onde os dados ficam

No **Supabase** (banco na nuvem, plano gratuito). Cada pessoa tem seu login, e as
duas contas ficam ligadas à mesma "casa" pelo código de convite.

- Tudo que é salvo vira uma linha da tabela `itens`, marcada com a casa.
- As regras de segurança (RLS, em `supabase/schema.sql`) só deixam membros da casa
  lerem e mudarem as linhas dela. Sem login, o banco não entrega nada.
- Quando um aparelho muda algo, o Supabase avisa os outros **em tempo real**.
- Uma cópia fica no aparelho, para o app abrir rápido.

## Contas a pagar

Cada conta tem `desde` (mês do primeiro vencimento) e `parcelas`:
`0` = todo mês, `1` = uma vez só, `N` = parcelada em N meses.
Conta de um mês que passou e não foi marcada como paga aparece como
**atrasada** no mês atual até alguém pagar.

## Fases

1. **Fase 1 (feita):** app funcionando no notebook.
2. **Fase 2 (feita):** GitHub Pages, instalável no celular, abre com o Windows.
3. **Fase 3 (feita):** nuvem com login, casa compartilhada e tempo real;
   contas atrasadas, avulsas e parceladas.
4. **Fase 4:** gráficos de evolução mês a mês, importar extrato do banco.

## Exercícios para aprender mexendo

- Troque a cor `--azul` em `style.css` e veja o app mudar.
- Adicione um campo "quem pagou" nos gastos (`formLancamento` em `app.js`).
- Crie um cartão novo na tela Início, por exemplo "maior gasto do mês".
