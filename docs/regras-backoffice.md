# Regras do Backoffice

Documento de regras do backoffice (`/admin`). Descreve o que o sistema **impõe hoje**, conferido no código em 02/10/2026 (branch `feat/checkout-fase-1`). Onde a regra vem de uma decisão de negócio, ela aparece com a origem.

**Como ler**
- **Regra:** o sistema bloqueia ou faz sozinho. O arquivo que a impõe está entre parênteses.
- **Pendente:** combinado ou promessa que ainda não existe no sistema. Fica na seção 12.

Documento irmão: [Regras das páginas de venda](./regras-paginas-de-venda.md).

---

## 1. Acesso e segurança

**Perfil.** Só existe o perfil **Admin**, e o Admin faz tudo (decisão de 27/09/2026). Não há perfis de supervisor ou de portaria nesta versão.

**Login**
- E-mail e senha. Toda a área `/admin` e as pré-visualizações exigem sessão válida; sem ela o sistema leva ao `/login` (`proxy.ts`). A checagem real acontece de novo em cada página e ação (`requireAdmin`).
- **5 senhas erradas seguidas** bloqueiam a conta por **15 minutos** (`login/actions.ts`). O bloqueio fica registrado na auditoria.
- A resposta de erro é a mesma para e-mail inexistente e senha errada, e o tempo de resposta não revela se o e-mail existe.

**Sessão**
- A sessão é um cookie assinado que carrega a *versão de sessão* do usuário. Quando a senha é trocada, redefinida ou a conta é desativada, a versão sobe e **todas as sessões abertas caem na hora** (`lib/auth.ts`, `lib/session.ts`).

**Política de senha** (`lib/password-policy.ts`), valida na tela e no servidor:
- Mínimo de 12 caracteres.
- Uma letra maiúscula, uma minúscula, um número e um símbolo.
- Sem o mesmo caractere 3 vezes seguidas.
- Não pode conter o nome nem partes do e-mail (3 letras ou mais).
- Não pode conter senhas comuns ("123456", "senha", "admin", "brasil" e semelhantes).
- A senha é guardada com bcrypt (custo 12). Nunca é guardada nem exibida em texto.

**Troca obrigatória.** Conta criada por outro admin, ou senha redefinida por outro admin, nasce com **troca obrigatória no primeiro acesso** (`/trocar-senha`). Trocar a própria senha exige a senha atual e uma nova diferente da atual.

## 2. Usuários (menu Sistema → Usuários)

- Só um admin cria usuários (`users/actions.ts`). Informe nome, e-mail e uma senha que cumpra a política. O e-mail é único.
- **Desativar** um usuário derruba as sessões dele na hora e não apaga o histórico.
- **Ninguém pode desativar o próprio acesso**, e **sempre deve restar ao menos um admin ativo**.
- **Redefinir senha** (por outro admin): define senha temporária, exige troca no próximo acesso, derruba as sessões e zera o contador de tentativas erradas.
- Toda criação, ativação, desativação e redefinição vai para a auditoria (seção 11).

## 3. Navegação

Uma só barra lateral (no celular, o botão ☰ abre a mesma barra como gaveta):

| Grupo | Itens |
|---|---|
| Principal | **Eventos** (página de abertura) · **Vendas** · **Check-in** · **Artistas** · **Locais** |
| Sistema | **Usuários** · **Configurações** |
| Rodapé | Conta: Minha senha · Sair |

- **Vendas** (menu): pedidos de **todos** os eventos, com busca.
- **Check-in** (menu): abre direto o evento de **hoje**; havendo mais de um, mostra a lista para escolher. Considera eventos publicados **e** com vendas encerradas, não arquivados, de hoje em diante.
- **Dentro de um evento** não há segundo menu lateral. O cabeçalho do evento tem **4 abas**: Visão geral · Vendas · Check-in · Configurar.

| Aba | Para quê |
|---|---|
| Visão geral | Acompanhar: situação, números, vendas por lote. **Não edita nada.** |
| Vendas | Pedidos deste evento. |
| Check-in | Conferência na portaria. |
| Configurar | As 6 etapas de cadastro, inclusive a **Publicação**. |

**Lista de Eventos** (menu Eventos), feita para centenas de eventos por ano:
- **Abas por período:** **Próximos** (ainda vão acontecer, mais perto primeiro; inclui rascunhos sem data) · **Passados** (já aconteceram, mais recentes primeiro) · **Arquivados**. Cada aba mostra a contagem.
- **Busca** por nome do show, cidade, local ou artista, e **filtro por artista**. A busca e o filtro valem para as três abas e para as contagens.
- **Paginação de 30 em 30**, com "Anterior / Próxima" e o intervalo mostrado ("31–60 de 412").
- Rascunho abre na **Configuração**; os demais abrem na **Visão geral**.

- **Rascunho novo** abre direto em **Configurar** (próxima etapa pendente). **Evento publicado** abre em **Visão geral**. Em **Configurar**, um evento já publicado abre em "Dados do evento".

## 4. Artistas

Todo evento nasce de um artista. O artista guarda a identidade que os eventos herdam.

**A tela do artista é simples.** Abre direto nos dados dele (identidade, cores, pixel, textos padrão). Os eventos aparecem só como um **resumo** ("412 eventos no total · 38 próximos") com o link **Ver eventos de {artista}**, que abre a lista de Eventos já filtrada por ele. Um artista pode ter centenas de eventos por ano; a lista completa nunca fica nessa tela.

**Dados do artista**
- Nome e **slug** (único, usado para montar o endereço dos eventos).
- **Logo** (aparece no topo das páginas de venda).
- **Cores:** escolha só a **cor principal**; o sistema sugere as outras 3 (secundária, destaque e fundo), e todas podem ser editadas. Há alerta de **contraste** quando uma combinação dificulta a leitura.
- **Só o logo é do artista** (é a marca). **Header, vídeo e imagem de compartilhamento são de cada evento**, na etapa "Página": não existe imagem padrão do artista e os eventos não herdam imagens.
- Textos padrão do espetáculo e da chamada, e link de volta à agenda do artista.
- **Pixel do Meta** e token da API de Conversões, valendo para todos os eventos (cada evento pode sobrescrever). O token é guardado criptografado.

**Desativar x excluir** (`artists/actions.ts`)
- **Desativar** (arquivar): o artista some das listas e não aceita eventos novos ("Artista desativado: reative antes de criar eventos"). Nada é apagado. É a saída quando já há vendas.
- **Excluir** é definitivo e **só é permitido se nenhum evento do artista tem pedidos**, porque pedido é registro financeiro. Exige **digitar o nome exato do artista** para confirmar. Apaga os eventos, lotes, poltronas, mídias e arquivos junto.

## 4b. Locais (teatros) e mapa de poltronas

Um **Local** é um teatro cadastrado uma vez, com o mapa de poltronas pronto para ser reaproveitado pelos eventos. *(Nesta fase o mapa é cadastrado e conferido; escolher o Local no evento e vender poltronas vem na fase seguinte.)*

- **Cadastro:** nome, estado e cidade (lista oficial do IBGE). Cada local tem um endereço (slug) único. Dá para **arquivar** (some da lista, o mapa fica guardado) e **excluir** (exige digitar o nome exato).
- **Mapa por setores:** cada setor tem **nome** (Plateia A, Camarote D…), **andar** (Plateia, Mezanino, Camarotes…) e **posição** (esquerda, centro, direita ou largura toda). Setores do mesmo andar e da mesma posição ficam um abaixo do outro. Cada andar mostra o **palco** no topo.
- **Fileiras em texto, uma por linha**, por exemplo `A: 1-7 | 8-21 ; pcd=20-21`:
  - `1-21` = poltronas de 1 a 21; `1-21, 23-29` pula o 22 (a numeração pode ter buracos); `1-33:2` = de 2 em 2 (lado ímpar) e `2-34:2` (lado par);
  - `|` desenha um **corredor** no meio da fileira;
  - depois de `;` ficam as marcações: **pcd, obeso, cortesia, cabine, bloqueada** (com os mesmos números) e `dir=desc` (mostra os números decrescendo da esquerda para a direita);
  - linhas começando com `#` são comentários.
- **Poltronas especiais** (PCD, obeso, cortesia, cabine técnica, bloqueada) **ficam fora da venda online**. Só as poltronas normais são "à venda".
- **Conferência com o PDF:** em cada setor dá para digitar o total que consta no PDF do teatro; o editor avisa se confere ("✓ Confere") ou quanto difere. O total de poltronas e quantas estão à venda aparecem no topo.
- **Gerador de fileiras** (de A até N com os mesmos números) para preencher rápido blocos iguais.
- **Ler o PDF do teatro e montar o mapa** (painel "PDF do teatro" ao lado do editor). Escolha o PDF (ou uma foto/imagem do mapa):
  - **PDF com texto (vetorial)** é lido **sem IA e sem enviar nada**: o sistema pega cada número com a posição na página e reconstrói setores (esquerdo, central, direito) e fileiras, com buracos, ímpares e pares. Quem quiser pode renomear os setores, ajustar o andar e marcar as poltronas especiais depois.
  - **PDF em imagem** (a maioria): botão **Ler o mapa com IA**. O painel sugere as páginas do mapa (pula páginas de regulamento), até 4 por leitura, e aceita uma dica opcional. **Só as páginas escolhidas são enviadas à IA, e só quando você pede.** Precisa da chave `ANTHROPIC_API_KEY` configurada; sem ela, o painel avisa e o mapa é montado à mão.
  - **A IA só propõe; quem confirma é você.** O resultado vai para o editor sem salvar. Os totais que o PDF cita (ex.: "Plateia A 256") preenchem o campo de conferência de cada setor, e o editor mostra "✓ Confere" ou "✕ Difere". Tabelas "inicial/final" do PDF são tratadas como a fonte mais confiável.
  - Se já houver setores montados, o sistema pede confirmação antes de substituí-los.
- **Prévia ao vivo** do mapa, que se ajusta à largura da tela e tem o botão **Tamanho real**.
- **PDF de referência:** abre ao lado do editor só para consulta. **O arquivo fica no computador de quem usa; não é enviado nem guardado** (por isso funciona até com PDFs de dezenas de MB).
- **O mapa só é salvo sem erros:** qualquer linha inválida (fileira repetida, número repetido, marcação fora da fileira, faixa invertida) mostra o número da linha e bloqueia o botão Salvar. Limites: 24 setores, 120 fileiras por setor, 300 poltronas por fileira e 6.000 por local.
- Toda criação, edição de dados, salvamento do mapa, arquivamento e exclusão ficam na **auditoria**.

## 5. Eventos: ciclo de vida

```
Rascunho ──(checklist completo + "Publicar")──► Publicado ──("Encerrar vendas")──► Vendas encerradas
    ▲                                              │                                      │
    └──────────────("Despublicar")─────────────────┘◄────────────("Reabrir vendas")──────┘
Qualquer estado ──("Arquivar")──► Arquivado (aba "Arquivados")
```

- **Rascunho:** não existe para o público (a página dá erro 404). Dá para pré-visualizar no backoffice.
- **Publicado:** a página vende.
- **Vendas encerradas:** a página mostra apenas o aviso de encerramento, com link para a agenda do artista se houver. **O check-in continua funcionando.**
- **Arquivar** tira o evento da lista de ativos e vai para a aba **Arquivados**. **Arquivar um evento publicado encerra as vendas** (o sistema pede confirmação). Pedidos e ingressos continuam guardados, e dá para **desarquivar**.
- **Todo o controle do ciclo de vida fica num lugar só:** Configurar → etapa 6 **Publicação** (publicar, encerrar, despublicar, reabrir, arquivar). **Despublicar** fica separado de "Encerrar vendas", com explicação e botão vermelho.
- Pedidos **nunca são apagados**, em nenhuma ação.

## 6. Eventos: as 6 etapas de Configurar

A etapa 0 (escolher o artista) vem antes, em "Novo evento", e é obrigatória.

### Etapa 1: Dados do evento
- **Nome do espetáculo**, **local** e **endereço**.
- **Estado primeiro, depois cidade**, escolhida na lista oficial de municípios do IBGE (5.571). Digitar a cidade à mão não é aceito, para não haver erro de grafia.
- **Data e horário** não podem estar no passado. Se informada, a **abertura dos portões** deve ser antes do início. Horário de término é opcional.
- **Classificação indicativa:** Livre, 10, 12, 14, 16 ou 18 anos, com observação opcional.
- **Slug** do endereço público: padrão `{artista}-{cidade}-{data}`, editável, **único**. **Depois de publicado o slug não muda** (os anúncios já apontam para ele).

### Etapa 2: Página
- **Título da chamada (headline)** é obrigatório (4 caracteres ou mais). Subtítulo e texto do botão são editáveis.
- **Descrição do evento** e **regras de acesso** (listas começam com "- "). Há um texto padrão de regras que pode ser editado.
- **Mídias** (limites na seção 7). A tela mostra uma pré-visualização da página.
- **Imagem de compartilhamento (og:image):** obrigatória para publicar (sempre a do próprio evento; não há imagem padrão do artista).

### Etapa 3: Ingressos
- **Limite de ingressos do evento:** obrigatório e maior que zero.
- **A soma das quantidades dos lotes não pode passar do limite.**
- Cada lote tem nome, categoria (inteira, meia-entrada, solidário, promocional), descrição opcional, preço, quantidade e período de venda opcional (início e fim; o fim não pode ser antes do início).
- **Preço mínimo de R$ 5,00** por lote (mínimo da Asaas). Cortesia gratuita ainda não existe.
- **Lote com vendas ou reservas:** a quantidade não pode ficar abaixo do que já foi vendido ou reservado; **o preço não pode ser reduzido**; **o lote não pode ser removido**. Para parar de vender, preencha o "Fim da venda".
- Lote que já aparece em pedidos antigos também não pode ser removido.
- Se outra pessoa mexer no mesmo evento ao mesmo tempo, o sistema avisa e pede para recarregar.

### Etapa 4: Lugares
- **Sem lugar marcado** é o padrão. **Lugar marcado está desativado** por enquanto (aparece como segunda opção, bloqueada).
- *(Preparado para depois:)* mapa simples em grade, de 1 a 26 fileiras (A–Z) e de 1 a 60 poltronas por fileira. Com poltrona vendida ou reservada, fileiras e assentos não mudam, e o evento não deixa de ser de lugar marcado.

### Etapa 5: Pixel e rastreamento
- Só o **Pixel do Meta** nesta versão. O evento herda o pixel do artista e pode ter o próprio.
- O Pixel ID tem só números (6 a 20). Há botão de **teste**, que envia um evento de verificação.
- Sem pixel (nem no artista, nem no evento), a página funciona normalmente, sem rastreamento.

### Etapa 6: Publicação
- **Pré-visualização** da página no desktop e no celular, na mesma tela.
- **Checklist**: o botão **Publicar** só libera com todos os itens cumpridos, e cada item pendente é um link para a etapa que falta:
  1. Nome do espetáculo
  2. Estado e cidade da lista oficial
  3. Local e endereço
  4. Data e horário no futuro
  5. Classificação indicativa
  6. Slug da URL
  7. Título da chamada
  8. Imagem de compartilhamento
  9. Limite de ingressos definido
  10. Ao menos um lote
  11. Soma dos lotes dentro do limite
  12. Tipo de lugar definido
  13. Mapa de poltronas gerado (só para lugar marcado)
- Depois de publicar, o sistema volta à Visão geral com a confirmação.
- **Evento publicado:** as alterações salvas nas etapas **entram no ar na hora**. Toda edição de evento publicado vai para a auditoria.
- Em qualquer etapa, **Salvar** guarda o rascunho; **Salvar e continuar** guarda e avança.

## 7. Mídias (imagens e vídeo)

Aceitos: JPG, PNG e WebP para imagens; MP4 (H.264) e MOV para vídeo. **SVG não é aceito** (poderia executar script). O servidor sempre reprocessa as imagens (converte para WebP, ou JPEG no caso da og:image).

| Item | Tamanho recomendado | Limite do arquivo |
|---|---|---|
| Logo | Horizontal, 600 × 150 px (altura mínima 120 px); PNG transparente é o ideal | 1 MB |
| Header desktop | 1920 × 1080 px (16:9) | 5 MB |
| Header celular (opcional) | 1080 × 1350 px (4:5, vertical) | 5 MB |
| Imagem de compartilhamento | 1200 × 630 px (1,91:1), recortada para 1200 × 630 | 5 MB |
| Vídeo da chamada | **Em pé, 9:16** (formato Reels), 1080 × 1920 px | **100 MB** e **até 2 minutos** |

- **O header aparece inteiro, sem corte.** Se o header celular não existir, o celular usa o do desktop. Evento sem header fica sem imagem de capa (não herda do artista).
- O **vídeo** só é aceito em pé (9:16, com tolerância de 10%). O envio vai direto do navegador para o armazenamento, por isso o limite de 100 MB e não o de 4,5 MB das funções. Gravado no iPhone: ajuste **Câmera › Formatos › Mais Compatível**, senão o vídeo sai em HEVC e não toca no Chrome.
- A tela de upload mostra o formato, o tamanho e a prévia antes de salvar.

## 8. Dinheiro e vendas (regras de preço)

Regras fixas da plataforma, que o administrador não edita (`lib/money.ts`):

- **Taxa de serviço: 10%** sobre o valor do ingresso, calculada **por unidade** e somada. Quem compra paga o ingresso mais a taxa (decisão de 27/09/2026).
- **Máximo de 10 ingressos por compra**, somando todos os lotes.
- **Parcelamento no cartão:** 1x, 2x, 3x e 6x **sem juros**; **12x com juros**. **Pix é sempre à vista.** A taxa de juros do 12x (2,99% ao mês) é só um valor de referência (ver Pendências).
- **Reserva de 15 minutos** assim que o pedido é criado. Se o pagamento não confirma, a reserva é liberada sozinha (limpeza diária automática e também ao abrir a página do evento).
- A reserva é **atômica**: ou reserva tudo o que o comprador escolheu, ou nada. Não existe venda acima da quantidade do lote.
- Dinheiro é guardado em **centavos**; datas em UTC e exibidas no horário de Brasília.

## 9. Vendas (pedidos)

- **Menu Vendas** (todos os eventos) e **aba Vendas** do evento usam a mesma lista, mostrando os 200 pedidos mais recentes.
- **Busca única:** nome, e-mail, telefone, CPF/CNPJ, código do ingresso (4 letras) ou número do pedido. Filtro por situação.
- **Situações do pedido:** Aguardando · Pago · Recusado · Expirado · Cancelado · Estornado.
- Pagamentos confirmam por **notificação (webhook) da Asaas**; se ela atrasar, o sistema consulta a Asaas por conta própria quando o comprador ainda está acompanhando o pedido há mais de 20 segundos. Cada notificação é processada **uma única vez** (sem duplicar ingressos).
- **Estorno e chargeback** na Asaas cancelam o pedido e os ingressos automaticamente. Não há botão de estorno no backoffice; o estorno é feito no painel da Asaas.
- Se um pagamento chegar **depois de a reserva expirar** e a vaga já tiver sido vendida, a Visão geral mostra um **alerta em vermelho** com os pedidos afetados, para estornar ou realocar à mão.
- **Dados do comprador são pessoais (LGPD).** Mostrar CPF, e-mail e telefone só para quem administra; não copiar para planilhas soltas nem mensagens.
- A pergunta "aceita receber informações de outros shows" (opcional, nunca pré-marcada) aparece como "aceita comunicações" no pedido. **Só use o contato do comprador para marketing se essa marca existir.**

## 10. Check-in

Duas formas de operar a conferência: **o link da portaria** (para a equipe, no celular) e **a tela do admin** (aba Check-in do evento). As duas usam a mesma regra de validação (um único registro atômico, sem dar entrada duas vezes).

### Link da portaria (equipe, sem conta de admin)

Na aba **Check-in** do evento, o bloco **Conferência na porta** cria o link `/conferencia/{código}` do evento.

- **Um link ativo por evento.** Criar um novo desativa o anterior. Só dá para criar com o evento **publicado** ou encerrado, nunca rascunho.
- **PIN de 6 números**, gerado na criação e **mostrado uma única vez** (o sistema guarda só um hash). Perdeu? **Gerar novo PIN**: quem estava conectado com o antigo é **desconectado na hora**.
- **Desativar o link** desconecta toda a equipe na hora.
- **O link expira sozinho 24 h depois do fim do evento** (ou do início, se não houver horário de término).
- O bloco mostra o link, um **QR Code do link** (para abrir com a câmera do celular da equipe), a data de criação e a validade.
- **Entrada da equipe:** cada pessoa informa **o nome** e o **PIN**. O nome fica registrado em cada entrada ("Porta · Ana"). **8 PINs errados bloqueiam o link por 10 minutos** (vale para todos, até para o PIN certo).
- A sessão da equipe dura até 14 h, vale só para aquele evento e **nunca dá acesso ao backoffice**.
- Criar, trocar PIN e desativar ficam na **auditoria**.

**O que a equipe faz na tela da portaria**
- **A leitura do QR pela câmera é o método padrão:** a câmera abre sozinha ao entrar e volta a abrir a cada "Próximo cliente". Se a câmera estiver bloqueada ou indisponível, a tela avisa e a busca continua funcionando.
- **Alternativas, logo abaixo da câmera:** **código de 4 caracteres** ou **busca por nome (sem acento) ou telefone** (também aceita o nome mesmo parecendo código, como "Ruth"). Ao buscar por texto, a câmera fecha para poupar bateria e reabre no próximo cliente.
- Em qualquer caso a tela mostra **a compra inteira**: nome do comprador, final do telefone e **todos os ingressos da compra**, cada um com código, lote, poltrona e situação (Pendente, Entrou às … por …, Cancelado). O ingresso que o cliente apresentou vem destacado ("lido agora"). Se a busca achar **mais de uma compra**, aparece uma lista para escolher.
- **Liberar:** os ingressos pendentes já vêm marcados; desmarque quem ainda não chegou e toque em **Liberar N entradas**. Quem chega depois entra pela mesma compra.
- **Resultado claro:** faixa verde com as entradas liberadas, ou vermelha quando algo não pode entrar (**já utilizado** com a hora e quem liberou, **cancelado/estornado**, **QR de outro evento**, **QR com assinatura inválida**, ingresso inexistente).
- **Dois celulares na porta:** se outro aparelho liberar o ingresso antes, o sistema não libera em dobro e avisa quem entrou e a que horas.
- Topo com **contador "X de Y"** e barra de progresso, atualizados a cada ação. Funciona **online** (conferência na hora no servidor).
- A equipe **não desfaz** entrada; desfazer é do admin.

### Tela do admin (aba Check-in)
- **Lista:** busca única por nome (ignora acento), e-mail ou telefone; também aceita código ou número do pedido. Botão "Fazer check-in" por participante. Contador "Check-ins feitos X de Y". Dá para **exportar** e **imprimir** a lista.
- **Código / QR:** digitar o código de 4 caracteres (sem 0, O, 1, I, L) ou usar leitor USB.
- **Desfazer check-in** exige um **motivo (3 caracteres ou mais)** e fica na auditoria com quem desfez.
- Todo check-in registra o método (QR, código, lista) e quem fez.

### Regras comuns
- **QR assinado:** cada ingresso tem um QR com assinatura (HMAC). Se a assinatura não confere, ou o QR é de **outro evento**, o sistema recusa.
- Resultados possíveis: **válido**, **já utilizado** (mostra quando), **cancelado** (pedido estornado), **de outro evento**, **código/QR inválido**.
- Eventos com **vendas encerradas continuam com check-in**.
- Em ambiente de teste existe gerador de participantes fictícios.

## 11. Configurações e auditoria

**Configurações** (menu Sistema)
- **Dados do vendedor:** razão social, CNPJ (validado), endereço, e-mail e WhatsApp de contato. Aparecem no rodapé das páginas de venda.
- **Textos legais:** regra da meia-entrada, política de cancelamento e explicação da taxa. Valem para todos os eventos.
- **Evento da página inicial:** qual evento abre em `/`. Só abre se estiver publicado (ou com vendas encerradas) e não arquivado; senão o endereço principal vai para o backoffice.
- **Limpar dados de teste:** só existe no ambiente de teste (pagamentos simulados) e exige digitar **LIMPAR**.

**Auditoria** (tabela de registro)
- Registram-se: criação, desativação e redefinição de usuário; bloqueio por tentativas; edição de evento publicado; arquivar e desarquivar; exclusão de artista; check-in e seu desfazer; estornos; conflitos de pagamento tardio; consultas públicas de "Meus ingressos" (só um código do IP, nunca CPF ou e-mail).
- Os registros não têm tela no backoffice ainda; ficam no banco.

## 12. Pendências e pontos de atenção

Itens que **ainda não existem**, ou que precisam de decisão antes de vender de verdade:

1. **Envio de e-mail ao comprador não existe.** A página promete "ingresso enviado por e-mail" e o texto da taxa cita "envio por e-mail", mas o sistema não envia nada. Hoje o comprador vê o ingresso na tela de confirmação e em **Meus ingressos**. É preciso implementar o envio (confirmação de compra e ingresso com QR) ou ajustar os textos.
2. **Juros do 12x:** 2,99% ao mês é um valor de referência. Confirmar com o financeiro.
3. **Revisão jurídica** dos textos padrão (meia-entrada, cancelamento, taxa, regras de acesso).
4. **Dados reais do vendedor** em Configurações (CNPJ, endereço, contato) e **links reais** de Termos de uso e Política de privacidade.
5. **Asaas em produção:** chave de API e webhook configurados. Sem a chave, produção não abre vendas reais (modo de demonstração com pagamento simulado).
6. **Lugar marcado:** desativado. Código do mapa existe, mas a escolha está bloqueada.
7. **Cortesia (ingresso gratuito)** e **perfis além de Admin:** fora desta versão.
8. **Tela de auditoria** e **botão de estorno** no backoffice: não existem.
9. **Conferência offline:** a portaria exige internet no local. Modo com queda de conexão (guardar a lista no celular e sincronizar depois) ficou para uma próxima fase.
10. **Outros pixels** (Google, TikTok): fora do escopo. Só Meta.
