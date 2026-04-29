Somadatta • Gerador de Proposta Comercial (versão mobile + paginação automática)

O que foi ajustado nesta versão
- quebra automática dos itens em mais páginas quando não cabe tudo
- reequilíbrio automático das páginas para evitar sumiço de texto no PDF
- botão para recolher/mostrar a prévia no celular
- salvar/imprimir direto na tela principal
- rascunho automático local
- integração completa com Apps Script + Google Sheets
- backend Apps Script agora está completo

Arquivos principais
- index.html
- style.css
- script.js
- apps_script_backend.gs

Como testar no computador ou celular
1. Coloque todos os arquivos na mesma pasta
2. Abra o arquivo index.html no navegador
3. Clique em "Carregar exemplo"
4. Adicione mais itens para testar a criação automática de novas páginas
5. Clique em "Salvar/Imprimir"
6. No navegador, escolha "Salvar como PDF"

Como usar no celular
- em telas menores a prévia pode ficar recolhida para facilitar o preenchimento
- use o botão "Mostrar prévia" para conferir o documento antes de salvar
- o botão "Salvar/Imprimir" continua disponível na tela principal

Como usar o Apps Script
1. Abra o arquivo apps_script_backend.gs
2. Cole tudo no Google Apps Script
3. Substitua o ID em SPREADSHEET_ID
4. Publique como Aplicativo da Web
5. Permita acesso para "Qualquer pessoa com o link"
6. Copie a URL gerada
7. Cole a URL no campo "URL do Web App" dentro da aplicação
8. Clique em "Testar conexão"
9. Depois clique em "Sincronizar"

Observação
- o sistema salva rascunhos no navegador mesmo sem Apps Script
- o Apps Script serve para centralizar/sincronizar os rascunhos em uma planilha
