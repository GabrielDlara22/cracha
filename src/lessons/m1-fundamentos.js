// Módulo 1 — Fundamentos do Active Directory.
import { M, B, K, OU, user, group, comp, ou, inOU, isMember, ran, logged, norm, answer, opened } from './kit.js';
import { LAB_PASSWORD } from '../core/lab.js';

const MOD = 'Fundamentos do AD';

export const MODULE1 = [
  // =====================================================================
  {
    id: 'dominio', module: MOD, emoji: '🏢', title: 'O que é um domínio e o Active Directory', minutes: 12,
    pages: [
      {
        title: 'O problema: 50 computadores, 50 senhas',
        html: `
<p>Imagine a <b>Café Brasil</b>, uma empresa com 50 funcionários. Cada um tem um computador. Sem nenhuma organização central, cada PC tem as <b>suas próprias contas</b>: a Ana tem um usuário no PC dela, mas se ela sentar no PC do João, não consegue entrar. Isso se chama <b>grupo de trabalho</b> (workgroup).</p>
<p>Agora pense no dia a dia da TI nesse cenário:</p>
<ul>
<li>🔑 A Ana esqueceu a senha? Alguém precisa ir <b>até o PC dela</b> trocar.</li>
<li>🚪 O Pedro saiu da empresa? Precisa apagar a conta dele em <b>cada computador</b> onde ela existe (e torcer para não esquecer nenhum).</li>
<li>📁 Quem pode abrir a pasta do Financeiro? Cada servidor tem a sua lista, e ninguém sabe ao certo.</li>
<li>🛡️ Bloquear pendrive em todos os PCs? Configurar <b>um por um</b>.</li>
</ul>
<p>Com 5 computadores isso é chato. Com 50 é inviável. Com 5.000 é impossível.</p>
<h3>💡 A solução: um "crachá" único</h3>
<p>Pense no crachá de uma empresa grande: é <b>um só</b>, emitido pela portaria, e abre só as portas que você tem direito. Se você é desligado, a portaria cancela o crachá e ele para de funcionar <b>em todas as portas ao mesmo tempo</b>.</p>
<p>O <b>domínio</b> é exatamente isso para a rede: uma conta única por pessoa (o "crachá"), guardada num lugar central, que vale em todos os computadores, pastas, impressoras e sistemas da empresa.</p>`,
        check: { q: 'O Pedro foi desligado. Num domínio, o que a TI precisa fazer para ele não entrar mais em nenhum computador?', options: ['Apagar a conta dele em cada PC', 'Desabilitar a conta dele uma vez só, no domínio', 'Trocar a senha de todos os PCs', 'Formatar o PC dele'], answer: 1, explain: 'A conta mora num lugar central. Desabilitou lá, ela para de funcionar em toda a empresa, como cancelar um crachá.' },
      },
      {
        title: 'Domínio, controlador de domínio e Active Directory',
        html: `
<p>Três nomes que aparecem juntos o tempo todo e que confundem no começo:</p>
<table class="t">
<tr><th>Termo</th><th>O que é</th><th>No laboratório</th></tr>
<tr><td><b>Domínio</b></td><td>O "clube": o conjunto de usuários, computadores e regras de uma organização. Tem um nome parecido com um site.</td><td><code>cafebrasil.local</code></td></tr>
<tr><td><b>Active Directory (AD)</b></td><td>O banco de dados (o "diretório") onde ficam guardados todos os objetos do domínio: usuários, grupos, computadores e as regras.</td><td>tudo que você vai ver nas telas</td></tr>
<tr><td><b>Controlador de domínio (DC)</b></td><td>O servidor que guarda o AD e responde "essa senha está certa?". Empresas têm pelo menos 2 (se um cai, o outro atende).</td><td><code>DC01</code> (192.168.10.5)</td></tr>
</table>
<h3>🎟️ O que acontece quando a Ana liga o PC e digita a senha</h3>
<ol>
<li>O PC da Ana (que é <b>membro do domínio</b>) manda o usuário e uma prova da senha para o DC01.</li>
<li>O DC01 confere no AD: a conta existe? está habilitada? não está bloqueada? a senha bate?</li>
<li>Se estiver tudo certo, o DC entrega um <b>"ingresso"</b> (o ticket do protocolo <b>Kerberos</b>). Com ele, a Ana abre pastas e sistemas sem digitar a senha de novo.</li>
<li>O PC aplica as <b>políticas de grupo</b> (GPOs): papel de parede, unidades de rede, bloqueios. Vamos estudar isso no módulo 3.</li>
</ol>
<div class="lab-map"><b>Nosso laboratório: a empresa "Café Brasil"</b><br>
🖥️ <b>DC01</b>: o controlador de domínio (é nele que você está "logado" como administrador)<br>
🗄️ <b>FS01</b>: o servidor de arquivos (as pastas compartilhadas)<br>
💻 <b>PC-ANA, PC-JOAO, PC-MARIA…</b>: os computadores dos funcionários<br>
👤 A senha de quase todas as contas do laboratório é <code>${LAB_PASSWORD}</code></div>
<p>⚠️ <b>Atenção ao estado do laboratório:</b> o AD da Café Brasil foi instalado às pressas por um estagiário. Está tudo "jogado" nos lugares padrão, tem gente com poder demais e algumas falhas de segurança. Ao longo do curso, você vai arrumar tudo isso, do jeito que um administrador de verdade faria.</p>`,
        check: { q: 'Quem confere se a senha da Ana está certa quando ela faz logon?', options: ['O próprio PC da Ana', 'O controlador de domínio (DC01)', 'O servidor de arquivos FS01', 'O roteador'], answer: 1, explain: 'É o DC que guarda o AD e valida a senha. O PC só pergunta.' },
      },
      {
        title: 'Objetos e a ferramenta ADUC',
        html: `
<p>Tudo dentro do AD é um <b>objeto</b>. Cada objeto tem um tipo e um monte de <b>atributos</b> (campos), como uma ficha de cadastro.</p>
<table class="t">
<tr><th></th><th>Objeto</th><th>Exemplos de atributos</th></tr>
<tr><td>👤</td><td>Usuário (user)</td><td>nome, logon, cargo, departamento, e-mail, senha, habilitado?</td></tr>
<tr><td>👥</td><td>Grupo (group)</td><td>nome, escopo, membros</td></tr>
<tr><td>💻</td><td>Computador (computer)</td><td>nome, sistema operacional, último logon</td></tr>
<tr><td>📂</td><td>Unidade organizacional (OU)</td><td>nome, descrição, GPOs vinculadas</td></tr>
</table>
<h3>🧰 Active Directory Users and Computers (ADUC)</h3>
<p>É a ferramenta que todo administrador abre dezenas de vezes por dia. No Windows Server, ela fica em ${M('Server Manager › Tools › Active Directory Users and Computers')}. No laboratório, também tem um atalho na <b>barra de tarefas</b> embaixo da tela.</p>
<ul>
<li>À <b>esquerda</b>, a árvore: o domínio <code>cafebrasil.local</code> e as "pastas" dentro dele.</li>
<li>À <b>direita</b>, o conteúdo da pasta selecionada.</li>
<li><b>Clique duplo</b> num objeto (ou botão direito › ${B('Properties')}) abre a ficha completa, com abas: ${B('General')}, ${B('Account')}, ${B('Organization')}, ${B('Member Of')}.</li>
<li>O <b>botão direito</b> é seu melhor amigo: quase toda ação está nele.</li>
</ul>
<h3>🪪 Os dois "nomes de logon"</h3>
<p>Cada usuário pode entrar de dois jeitos, e ambos levam à mesma conta:</p>
<ul>
<li><code>CAFEBRASIL\\ana.souza</code>: o formato antigo, <b>DOMÍNIO\\usuário</b>. O "CAFEBRASIL" é o <b>nome NetBIOS</b> do domínio (curto, em maiúsculas).</li>
<li><code>ana.souza@cafebrasil.local</code>: o <b>UPN</b> (User Principal Name), com cara de e-mail.</li>
</ul>
<h3>⌨️ E o PowerShell?</h3>
<p>Tudo que se faz clicando também se faz com comandos no <b>PowerShell</b> (o ícone azul <code>&gt;_</code> na barra de tarefas). Por exemplo, <code>Get-ADUser ana.souza</code> mostra a conta da Ana. Nos primeiros capítulos você vai usar mais as telas; no módulo 5, o PowerShell vira protagonista.</p>`,
        check: { q: 'CAFEBRASIL\\ana.souza e ana.souza@cafebrasil.local são…', options: ['Duas contas diferentes', 'Dois jeitos de escrever o logon da mesma conta', 'Um usuário e um e-mail sem relação', 'A conta local e a conta de domínio'], answer: 1, explain: 'O primeiro é o formato DOMÍNIO\\usuário (NetBIOS); o segundo é o UPN. Mesma conta.' },
      },
    ],
    quiz: [
      { q: 'O que é o Active Directory?', options: ['Um antivírus', 'O banco de dados central de usuários, grupos, computadores e regras do domínio', 'Um programa de e-mail', 'Um tipo de cabo de rede'], answer: 1, explain: 'O AD é o diretório: o "cadastro" central do domínio.' },
      { q: 'Qual servidor guarda o AD e valida as senhas?', options: ['Servidor de arquivos', 'Controlador de domínio (DC)', 'Servidor web', 'Impressora'], answer: 1, explain: 'O DC (no laboratório, DC01).' },
      { q: 'Sem domínio (grupo de trabalho), a conta da Ana existe…', options: ['Em todos os PCs automaticamente', 'Só no PC onde foi criada', 'No servidor de arquivos', 'Na nuvem'], answer: 1, explain: 'Em workgroup cada PC tem suas contas locais. É exatamente o problema que o domínio resolve.' },
    ],
    mission: {
      goal: 'Dê uma volta pelo AD da Café Brasil: abra o ADUC, investigue a ficha da Ana e rode seu primeiro comando no PowerShell.',
      steps: [
        `Na barra de tarefas (embaixo), clique em ${B('👥 Usuários (ADUC)')} (ou ${M('Server Manager › Tools › Active Directory Users and Computers')}).`,
        `Na árvore da esquerda, clique em <b>cafebrasil.local</b> e depois em <b>Users</b>. Repare que os funcionários estão todos ali, misturados com contas do sistema.`,
        `Dê <b>clique duplo</b> em <b>Ana Souza</b>. Na aba ${B('Organization')}, veja o campo <b>Job Title</b> (cargo).`,
        `Na aba ${B('Account')}, repare no campo <b>User logon name (pre-Windows 2000)</b>: o nome NetBIOS do domínio aparece antes da barra.`,
        `Abra o ${B('>_ PowerShell')} na barra de tarefas e digite <code>Get-ADUser ana.souza</code> + ${K('Enter')}.`,
      ],
      cli: '<code>Get-ADUser ana.souza -Properties Title</code> mostra a conta já com o cargo.',
      tasks: [
        { text: 'Acertar o teste rápido', check: (d, ctx) => ctx.quizDone.has('dominio') },
        opened('aduc', 'Abrir o Active Directory Users and Computers'),
        answer('dom-title', 'Qual o cargo (Job Title) da Ana Souza?', 'ex.: Analista…', (a) => norm(a) === norm('Analista Financeira'), 'Analista Financeira'),
        answer('dom-netbios', 'Qual o nome NetBIOS do domínio?', 'ex.: EMPRESA', (a) => norm(a).replace(/\\/g, '') === 'cafebrasil', 'CAFEBRASIL'),
        { text: 'Rodar Get-ADUser no PowerShell', check: (d, ctx) => ran(ctx, /^get-aduser\b/i) },
      ],
      hints: [
        'O cargo está em Properties › Organization › Job Title. Escreva exatamente como aparece.',
        'O nome NetBIOS é a parte antes da barra em CAFEBRASIL\\ana.souza.',
        'No PowerShell, digite Get-ADUser ana.souza e aperte Enter.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'ous', module: MOD, emoji: '🌳', title: 'A árvore do AD: OUs e o nome DN', minutes: 15,
    pages: [
      {
        title: 'Containers × Unidades Organizacionais (OUs)',
        html: `
<p>Quando o domínio é instalado, ele já vem com algumas "pastas" prontas:</p>
<ul>
<li>📁 <b>Users</b>: onde caem os usuários criados sem escolher lugar</li>
<li>📁 <b>Computers</b>: onde caem os PCs que entram no domínio</li>
<li>📁 <b>Builtin</b>: grupos internos do sistema (Administrators, Users…)</li>
<li>📂 <b>Domain Controllers</b>: os controladores de domínio</li>
</ul>
<p>Repare que os três primeiros têm um ícone de pasta simples: são <b>containers</b>. O último tem um ícone diferente: é uma <b>Unidade Organizacional (OU)</b>.</p>
<h3>🤔 Qual a diferença?</h3>
<table class="t">
<tr><th></th><th>Container (Users, Computers)</th><th>OU (criada por você)</th></tr>
<tr><td>Guarda objetos</td><td>✅</td><td>✅</td></tr>
<tr><td>Pode criar outras dentro</td><td>❌</td><td>✅ (OU dentro de OU)</td></tr>
<tr><td>Recebe <b>GPO</b> (políticas)</td><td>❌ <b>não!</b></td><td>✅</td></tr>
<tr><td>Delegar administração (ex.: RH reseta senha do RH)</td><td>limitado</td><td>✅</td></tr>
</table>
<p>Essa linha do GPO é a mais importante: <b>quem fica no container Users nunca recebe as políticas específicas da empresa</b>. É por isso que o primeiro trabalho de qualquer administrador num AD novo é criar uma estrutura de OUs e tirar todo mundo dos containers padrão.</p>`,
        check: { q: 'Por que não é bom deixar os funcionários no container "Users"?', options: ['Porque ele fica cheio', 'Porque containers não recebem GPO', 'Porque o nome é em inglês', 'Porque usuários ali não conseguem logar'], answer: 1, explain: 'Containers padrão não aceitam vínculo de GPO. As políticas da empresa nunca chegariam a essas contas.' },
      },
      {
        title: 'Planejando a estrutura da Café Brasil',
        html: `
<p>Não existe estrutura "certa", mas existem boas práticas. A mais importante: <b>separe usuários de computadores</b>, porque as GPOs têm uma parte que vale para pessoas e outra que vale para máquinas (módulo 3).</p>
<p>A estrutura que vamos montar:</p>
<pre class="tree">cafebrasil.local
├─ 📁 Builtin, Computers, Users      (padrão: vamos esvaziar)
├─ 📂 Domain Controllers             (padrão: não mexa)
└─ 📂 CafeBrasil                     ← uma OU "raiz" da empresa
   ├─ 📂 Usuarios
   │  ├─ 📂 Financeiro
   │  ├─ 📂 Comercial
   │  └─ … (Marketing, RH, TI, Diretoria, Filial Rio)
   ├─ 📂 Computadores
   ├─ 📂 Servidores
   └─ 📂 Grupos</pre>
<h3>📏 Dicas de quem já apanhou</h3>
<ul>
<li>Uma OU "raiz" com o nome da empresa (<code>CafeBrasil</code>) separa o que é seu do que é do sistema.</li>
<li>Evite acentos e espaços nos nomes de OU (<code>Usuarios</code>, não <code>Usuários</code>): eles aparecem em scripts o tempo todo.</li>
<li>Não copie o organograma inteiro: 3 ou 4 níveis bastam. Cada nível a mais é um caminho mais longo para digitar.</li>
<li>Deixe ligada a opção <b>Protect container from accidental deletion</b> (proteger contra exclusão acidental). Apagar uma OU apaga <b>tudo</b> dentro dela.</li>
</ul>`,
        check: { q: 'Por que é boa prática separar usuários e computadores em OUs diferentes?', options: ['Para ficar bonito', 'Porque as GPOs têm partes diferentes para pessoas e para máquinas', 'Porque o AD não aceita misturar', 'Para economizar espaço'], answer: 1, explain: 'Configurações de computador (ex.: bloquear USB) e de usuário (ex.: mapear unidade) são aplicadas de jeitos diferentes. Separar facilita.' },
      },
      {
        title: 'O "endereço" de cada objeto: o DN',
        html: `
<p>Todo objeto do AD tem um endereço único chamado <b>Distinguished Name (DN)</b>. Ele é lido <b>de trás para frente</b>, do mais geral para o mais específico, como um endereço de correspondência:</p>
<div class="big-ip" style="font-size:1.05rem">CN=Ana Souza,<span class="host">OU=Financeiro,OU=Usuarios,OU=CafeBrasil</span>,<span class="net">DC=cafebrasil,DC=local</span></div>
<table class="t">
<tr><th>Pedaço</th><th>Significa</th><th>Analogia</th></tr>
<tr><td><code>DC=cafebrasil,DC=local</code></td><td>Domain Component: o domínio cafebrasil.local</td><td>a cidade</td></tr>
<tr><td><code>OU=CafeBrasil</code></td><td>a OU da empresa</td><td>o bairro</td></tr>
<tr><td><code>OU=Usuarios</code> › <code>OU=Financeiro</code></td><td>OUs dentro de OUs</td><td>rua e número</td></tr>
<tr><td><code>CN=Ana Souza</code></td><td>Common Name: o objeto em si</td><td>o morador</td></tr>
</table>
<p>Repare: <b>OUs</b> usam <code>OU=</code>, mas containers padrão (como Users) usam <code>CN=</code>. Por isso a Ana, hoje, está em <code>CN=Ana Souza,CN=Users,DC=cafebrasil,DC=local</code>.</p>
<p>Você vai digitar DNs no PowerShell o tempo todo, por exemplo para dizer <b>onde</b> criar um usuário (<code>-Path "OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"</code>). Também existe o <b>nome canônico</b>, mais legível e na ordem "normal": <code>cafebrasil.local/CafeBrasil/Usuarios/Financeiro/Ana Souza</code>.</p>`,
        check: { q: 'Qual é o DN da OU Comercial, que fica dentro de Usuarios, que fica dentro de CafeBrasil?', options: ['OU=CafeBrasil,OU=Usuarios,OU=Comercial,DC=cafebrasil,DC=local', 'OU=Comercial,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local', 'cafebrasil.local/Comercial', 'CN=Comercial,CN=Users,DC=cafebrasil,DC=local'], answer: 1, explain: 'Do mais específico (Comercial) para o mais geral (o domínio).' },
      },
    ],
    quiz: [
      { q: 'Qual destes pode receber uma GPO?', options: ['O container Users', 'O container Computers', 'Uma OU criada por você', 'O container Builtin'], answer: 2, explain: 'Só OUs, o domínio e sites recebem GPO.' },
      { q: 'No DN, a parte DC=cafebrasil,DC=local representa…', options: ['O controlador de domínio', 'O domínio cafebrasil.local', 'O servidor de arquivos', 'Um grupo'], answer: 1, explain: 'DC aqui é Domain Component (componente do nome do domínio), não Domain Controller.' },
      { q: 'O que a opção "Protect container from accidental deletion" faz?', options: ['Criptografa a OU', 'Impede apagar a OU sem antes desmarcar a opção', 'Esconde a OU', 'Faz backup automático'], answer: 1, explain: 'É uma trava contra o clique errado que apagaria a OU e tudo dentro dela.' },
    ],
    mission: {
      goal: 'Crie a estrutura de OUs da Café Brasil: CafeBrasil › (Usuarios, Computadores, Grupos) e, dentro de Usuarios, Financeiro e Comercial.',
      steps: [
        `No ${B('Active Directory Users and Computers')}, clique com o <b>botão direito</b> em <b>cafebrasil.local</b> › ${B('New')} › ${B('Organizational Unit')}.`,
        `Nome: <code>CafeBrasil</code>. Deixe marcado ${B('Protect container from accidental deletion')} e clique ${B('OK')}.`,
        `Botão direito na nova OU <b>CafeBrasil</b> › ${B('New')} › ${B('Organizational Unit')}: crie <code>Usuarios</code>. Repita para <code>Computadores</code> e <code>Grupos</code>.`,
        `Botão direito em <b>Usuarios</b> › ${B('New')} › ${B('Organizational Unit')}: crie <code>Financeiro</code> e depois <code>Comercial</code>.`,
        'Escreva o DN da OU Financeiro na tarefa abaixo (dica: o próprio laboratório mostra o DN na barra de status quando você seleciona a OU).',
      ],
      cli: `<code>New-ADOrganizationalUnit -Name Financeiro -Path "${OU('Usuarios', 'CafeBrasil')}"</code>`,
      tasks: [
        { text: 'OU CafeBrasil na raiz do domínio', check: (d) => !!ou(d, 'CafeBrasil') },
        { text: 'OUs Usuarios, Computadores e Grupos dentro de CafeBrasil', check: (d) => ['Usuarios', 'Computadores', 'Grupos'].every((n) => ou(d, `CafeBrasil/${n}`)) },
        { text: 'OUs Financeiro e Comercial dentro de Usuarios', check: (d) => ou(d, 'CafeBrasil/Usuarios/Financeiro') && ou(d, 'CafeBrasil/Usuarios/Comercial') },
        answer('ous-dn', 'Escreva o DN da OU Financeiro', 'OU=…,DC=cafebrasil,DC=local', (a) => norm(a) === norm(OU('Financeiro', 'Usuarios', 'CafeBrasil')), OU('Financeiro', 'Usuarios', 'CafeBrasil')),
      ],
      hints: [
        'Os nomes precisam ser exatamente CafeBrasil, Usuarios, Computadores, Grupos, Financeiro e Comercial (sem acento).',
        'Criou no lugar errado? Botão direito na OU › Move… Ou, para apagar, desmarque a proteção em Properties › Object antes.',
        'O DN vai do mais específico para o domínio: OU=Financeiro,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local',
      ],
    },
  },

  // =====================================================================
  {
    id: 'usuarios', module: MOD, emoji: '👤', title: 'Contas de usuário', minutes: 18,
    pages: [
      {
        title: 'Anatomia de uma conta de usuário',
        html: `
<p>A conta de usuário é o "crachá" de cada pessoa. Ela tem campos para <b>entrar</b> (logon e senha) e campos de <b>cadastro</b> (cargo, departamento, telefone…).</p>
<table class="t">
<tr><th>Campo (na tela)</th><th>Atributo</th><th>Exemplo</th><th>Para quê</th></tr>
<tr><td>First name / Last name</td><td>givenName / sn</td><td>Lucas / Ferreira</td><td>nome da pessoa</td></tr>
<tr><td>Full name</td><td>cn / name</td><td>Lucas Ferreira</td><td>como aparece nas listas</td></tr>
<tr><td>User logon name</td><td>userPrincipalName (UPN)</td><td>lucas.ferreira@cafebrasil.local</td><td>logon no formato e-mail</td></tr>
<tr><td>User logon name (pre-Windows 2000)</td><td>sAMAccountName</td><td>lucas.ferreira</td><td>logon CAFEBRASIL\\lucas.ferreira (máx. 20 caracteres)</td></tr>
<tr><td>Job Title / Department</td><td>title / department</td><td>Assistente Financeiro / Financeiro</td><td>assinatura de e-mail, organograma, filtros</td></tr>
</table>
<h3>📛 Padrão de nomes</h3>
<p>Escolha <b>um</b> padrão e siga sempre. O mais comum no Brasil é <code>nome.sobrenome</code>. Quando dá homônimo (dois "Lucas Ferreira"), acrescente algo: <code>lucas.ferreira2</code> ou <code>lucas.fsilva</code>. Evite acentos e espaços no logon.</p>
<p>💡 Os campos de cadastro parecem "enfeite", mas muitos sistemas leem o AD: o Outlook/Teams mostra o cargo, o RH gera organograma pelo campo Manager, e você vai usar o Department para filtrar pessoas no PowerShell.</p>`,
        check: { q: 'Qual campo vira o logon no formato CAFEBRASIL\\lucas.ferreira?', options: ['Full name', 'User logon name (pre-Windows 2000) / sAMAccountName', 'Job Title', 'Display name'], answer: 1, explain: 'O sAMAccountName é o logon "antigo", usado depois da barra.' },
      },
      {
        title: 'As opções de senha da conta',
        html: `
<p>Ao criar um usuário, a segunda tela do assistente pede a senha e quatro caixinhas. Entenda cada uma, porque elas viram chamado se forem marcadas errado:</p>
<table class="t">
<tr><th>Opção</th><th>Quando usar</th></tr>
<tr><td>✅ <b>User must change password at next logon</b></td><td><b>Sempre</b> em conta nova ou senha resetada. Você cria uma senha provisória; no primeiro logon a pessoa é obrigada a criar a dela, que nem a TI conhece.</td></tr>
<tr><td><b>User cannot change password</b></td><td>Quase nunca. Só para contas compartilhadas muito específicas (ex.: um quiosque).</td></tr>
<tr><td>⚠️ <b>Password never expires</b></td><td>Evite em contas de pessoas: a senha fica igual para sempre. Aparece em contas de serviço (programas), e mesmo assim deve ser documentado.</td></tr>
<tr><td><b>Account is disabled</b></td><td>Para criar a conta antes da pessoa chegar, ou nas férias/desligamento.</td></tr>
</table>
<h3>🔒 Como entregar a senha provisória</h3>
<p>Nunca por e-mail do próprio usuário (ele ainda não tem acesso!) nem num papel colado no monitor. O ideal é entregar pessoalmente ou pelo gestor, e a senha só vale até o primeiro logon, por causa da primeira opção acima.</p>
<p>A senha precisa obedecer a <b>política de senhas do domínio</b> (tamanho mínimo e complexidade). Hoje a da Café Brasil exige 7+ caracteres e 3 destes 4: minúscula, MAIÚSCULA, número e símbolo. Se a senha não atender, o AD recusa e mostra um erro.</p>`,
        check: { q: 'Qual opção deve ser marcada ao criar a conta de um funcionário novo?', options: ['Password never expires', 'User cannot change password', 'User must change password at next logon', 'Nenhuma'], answer: 2, explain: 'Assim a senha provisória só serve para o primeiro logon e a pessoa cria a dela.' },
      },
      {
        title: 'O primeiro logon e a Estação de trabalho',
        html: `
<p>Criar a conta é metade do trabalho. A outra metade é <b>testar</b>: a pessoa consegue entrar? Para isso o laboratório tem a ferramenta ${B('💻 Estação de trabalho')} na barra de tarefas. Ela simula alguém sentando num PC da empresa e apertando ${K('Ctrl')}+${K('Alt')}+${K('Del')}.</p>
<ol>
<li>Escolha o computador (ex.: <b>PC-ANA</b>), digite o usuário e a senha.</li>
<li>Se a conta tiver "must change password", aparece a tela <b>"A senha do usuário deve ser alterada"</b>: digite uma senha nova (que obedeça à política).</li>
<li>Depois do logon você vê a área de trabalho daquela pessoa: unidades de rede, papel de parede, bloqueios. Tudo que o AD e as GPOs aplicaram.</li>
</ol>
<p>Cada passo mostra <b>o que o controlador de domínio conferiu</b>. Quando algo der errado no curso (conta bloqueada, senha expirada, GPO que não aplicou), é aqui que você vai investigar.</p>
<h3>🚚 Movendo objetos</h3>
<p>Para levar a Ana do container Users para a OU Financeiro: botão direito nela › ${B('Move...')} › escolha a OU › ${B('OK')}. Dá para selecionar vários com ${K('Ctrl')}+clique e mover todos de uma vez. Mover <b>não</b> muda a senha nem os grupos da pessoa: só o "endereço" (o DN) e as GPOs que ela recebe.</p>`,
        check: { q: 'Mover a Ana do container Users para a OU Financeiro muda o quê?', options: ['A senha dela', 'Os grupos dela', 'O "endereço" (DN) e as GPOs que ela recebe', 'Nada, é só visual'], answer: 2, explain: 'Senha e grupos continuam. Muda o DN e, por consequência, quais GPOs se aplicam.' },
      },
    ],
    quiz: [
      { q: 'O que significa sAMAccountName?', options: ['O e-mail', 'O logon "pre-Windows 2000" (DOMÍNIO\\usuário)', 'O nome completo', 'O cargo'], answer: 1, explain: 'É o nome de logon curto (até 20 caracteres).' },
      { q: 'Por que evitar "Password never expires" em contas de pessoas?', options: ['A conta fica lenta', 'A senha nunca muda, e uma senha vazada vale para sempre', 'A pessoa não consegue logar', 'É proibido pelo Windows'], answer: 1, explain: 'Senhas vazam (phishing, reaproveitamento). Expiração limita o estrago.' },
      { q: 'A Ana mudou de setor. O que fazer no AD?', options: ['Apagar e criar de novo', 'Mover a conta para a OU do novo setor (e ajustar grupos e Department)', 'Trocar a senha', 'Nada'], answer: 1, explain: 'Mover preserva a conta, o histórico e o SID.' },
    ],
    mission: {
      goal: 'Coloque a Ana no Financeiro e o João no Comercial, crie a conta do novo funcionário Lucas Ferreira e teste o primeiro logon dele.',
      steps: [
        `No ADUC, abra o container <b>Users</b>. Botão direito em <b>Ana Souza</b> › ${B('Move...')} › escolha <b>CafeBrasil › Usuarios › Financeiro</b> › ${B('OK')}. Faça o mesmo com <b>João Silva</b> para <b>Comercial</b>.`,
        `Botão direito na OU <b>Financeiro</b> › ${B('New')} › ${B('User')}. First name <code>Lucas</code>, Last name <code>Ferreira</code>, User logon name <code>lucas.ferreira</code> › ${B('Next')}.`,
        `Senha <code>${LAB_PASSWORD}</code> (duas vezes), deixe marcado ${B('User must change password at next logon')} › ${B('Next')} › ${B('Finish')}.`,
        `Clique duplo no Lucas › aba ${B('Organization')}: Job Title <code>Assistente Financeiro</code>, Department <code>Financeiro</code> › ${B('OK')}.`,
        `Abra a ${B('💻 Estação de trabalho')}: computador <b>PC-ANA</b>, usuário <code>lucas.ferreira</code>, senha <code>${LAB_PASSWORD}</code>. Na tela de troca, crie uma senha nova (ex.: <code>Fin#Nova2026</code>).`,
      ],
      cli: `<code>New-ADUser -Name "Lucas Ferreira" -SamAccountName lucas.ferreira -Path "${OU('Financeiro', 'Usuarios', 'CafeBrasil')}" -AccountPassword (ConvertTo-SecureString "${LAB_PASSWORD}" -AsPlainText -Force) -Enabled $true -ChangePasswordAtLogon $true</code>`,
      tasks: [
        { text: 'Ana Souza na OU Financeiro e João Silva na OU Comercial', check: (d) => inOU(d, user(d, 'ana.souza'), 'CafeBrasil/Usuarios/Financeiro') && inOU(d, user(d, 'joao.silva'), 'CafeBrasil/Usuarios/Comercial') },
        { text: 'Conta lucas.ferreira (Lucas / Ferreira) criada e habilitada na OU Financeiro', check: (d) => { const u = user(d, 'lucas.ferreira'); return inOU(d, u, 'CafeBrasil/Usuarios/Financeiro') && u.attrs.enabled && u.attrs.given === 'Lucas' && u.attrs.surname === 'Ferreira'; } },
        { text: 'Cargo e departamento (Financeiro) preenchidos no Lucas', check: (d) => { const u = user(d, 'lucas.ferreira'); return !!u?.attrs.title && /^financeiro$/i.test(u.attrs.department); } },
        { text: 'Primeiro logon do Lucas feito, com troca obrigatória de senha', check: (d, ctx) => logged(ctx, 'lucas.ferreira', (l) => l.ok && l.changed) },
      ],
      hints: [
        'Mover: botão direito no usuário › Move… e escolha a OU na árvore que aparece.',
        'Se a conta nasceu desabilitada, é porque faltou a senha. Botão direito › Reset Password… e depois Enable Account.',
        'Na troca de senha do primeiro logon, a senha nova não pode conter o nome do usuário (ex.: "Lucas") e precisa de 3 tipos de caractere.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'senhas', module: MOD, emoji: '🔐', title: 'Senhas, bloqueio e desbloqueio', minutes: 15,
    pages: [
      {
        title: 'O chamado número 1 do suporte',
        html: `
<p>Segunda-feira, 8h05. O telefone toca: <i>"Minha conta bloqueou!"</i>. Esse é, de longe, o chamado mais comum de qualquer help desk. E nesta semana a TI da Café Brasil ligou uma configuração nova:</p>
<div class="lab-map">🔒 <b>Account lockout threshold = 5</b>: depois de <b>5 senhas erradas seguidas</b>, a conta é <b>bloqueada</b> por 30 minutos (ou até um administrador desbloquear).</div>
<h3>🛡️ Por que bloquear?</h3>
<p>Sem bloqueio, um atacante (ou um programa) pode tentar milhares de senhas por minuto numa conta até acertar: é o ataque de <b>força bruta</b>. Com bloqueio, depois de poucas tentativas a conta trava e o ataque para.</p>
<table class="t">
<tr><th>Configuração</th><th>O que é</th><th>Valor comum</th></tr>
<tr><td>Account lockout threshold</td><td>quantas senhas erradas seguidas bloqueiam</td><td>5 a 10 (0 = nunca bloqueia ⚠️)</td></tr>
<tr><td>Account lockout duration</td><td>quanto tempo fica bloqueada</td><td>15 a 30 min</td></tr>
<tr><td>Reset account lockout counter after</td><td>depois de quanto tempo o contador de erros zera</td><td>15 a 30 min</td></tr>
</table>
<p>Hoje cedo a <b>Paula Martins</b> (RH) voltou de férias, esqueceu a senha nova e errou 5 vezes. A conta dela está bloqueada.</p>`,
        check: { q: 'Com threshold = 5, quando a conta bloqueia?', options: ['Na 1ª senha errada', 'Depois de 5 senhas erradas seguidas', 'Depois de 5 dias', 'Nunca'], answer: 1, explain: 'O contador soma erros seguidos; no 5º, bloqueia.' },
      },
      {
        title: 'Desbloquear × Resetar a senha',
        html: `
<p>São duas ações <b>diferentes</b>, e confundir as duas é erro clássico de iniciante:</p>
<table class="t">
<tr><th></th><th>🔓 Desbloquear (Unlock)</th><th>🔑 Resetar a senha (Reset Password)</th></tr>
<tr><td>Quando</td><td>A pessoa <b>sabe</b> a senha, só errou demais (ou outro aparelho com a senha velha ficou tentando)</td><td>A pessoa <b>esqueceu</b> a senha</td></tr>
<tr><td>A senha muda?</td><td>Não</td><td>Sim: você define uma provisória</td></tr>
<tr><td>Onde</td><td>Properties › ${B('Account')} › ☑ <b>Unlock account</b></td><td>Botão direito › ${B('Reset Password...')}</td></tr>
<tr><td>Marcar "must change"?</td><td>—</td><td>✅ Sempre (a provisória só serve uma vez)</td></tr>
</table>
<p>A tela de ${B('Reset Password...')} também tem a caixinha <b>Unlock the user's account</b>, para fazer as duas coisas de uma vez quando a pessoa esqueceu a senha <i>e</i> bloqueou.</p>
<h3>🕵️ Antes de resetar: confirme quem está pedindo</h3>
<p>"Oi, sou o diretor, reseta minha senha, estou viajando e preciso urgente!" é o golpe mais velho do mundo (<b>engenharia social</b>). Empresas sérias têm um procedimento: ligar de volta para o ramal cadastrado, confirmar com o gestor, ou pedir que a própria pessoa venha até a TI.</p>`,
        check: { q: 'O João esqueceu a senha. O que você faz?', options: ['Desbloqueia a conta', 'Reseta a senha com uma provisória e marca "must change password"', 'Cria uma conta nova', 'Desabilita a conta'], answer: 1, explain: 'Esqueceu = reset. E a provisória deve ser trocada no próximo logon.' },
      },
      {
        title: 'Investigando: quem está bloqueado e por quê',
        html: `
<p>Três lugares para olhar:</p>
<ol>
<li><b>Na ficha do usuário</b>: Properties › ${B('Account')}. Se estiver bloqueada, a caixinha mostra <i>"Unlock account. This account is currently locked out on this Active Directory Domain Controller."</i></li>
<li><b>No PowerShell</b>: <code>Search-ADAccount -LockedOut</code> lista todas as contas bloqueadas do domínio de uma vez.</li>
<li><b>No log de eventos de segurança</b> do DC (${B('Event Viewer')}): o evento <b>4740</b> registra cada bloqueio e <b>de qual computador</b> vieram as tentativas. O <b>4625</b> é cada logon que falhou; o <b>4624</b>, cada logon com sucesso.</li>
</ol>
<p>💡 Conta que bloqueia toda hora, mesmo depois de desbloquear? Quase sempre é um aparelho (celular, notebook antigo, um mapeamento salvo) tentando a <b>senha velha</b> sozinho. O evento 4740 mostra de qual máquina vem.</p>`,
        check: { q: 'Qual evento do log de segurança registra que uma conta foi bloqueada?', options: ['4624', '4625', '4740', '404'], answer: 2, explain: '4740 = conta bloqueada (e mostra o computador de origem).' },
      },
    ],
    quiz: [
      { q: 'Desbloquear a conta muda a senha?', options: ['Sim', 'Não', 'Só se marcar uma opção', 'Depende do dia'], answer: 1, explain: 'Unlock só zera o bloqueio. A senha continua a mesma.' },
      { q: 'Account lockout threshold = 0 significa…', options: ['Bloqueia na primeira tentativa', 'Nunca bloqueia (força bruta liberada)', 'A conta está desabilitada', 'Senha em branco'], answer: 1, explain: 'Zero desliga o bloqueio. É um dos primeiros itens que auditorias reclamam.' },
      { q: 'Qual comando lista as contas bloqueadas?', options: ['Get-ADUser -Locked', 'Search-ADAccount -LockedOut', 'Unlock-ADAccount -All', 'net lock'], answer: 1, explain: 'Search-ADAccount -LockedOut. Dá até para emendar: | Unlock-ADAccount.' },
    ],
    mission: {
      goal: 'Atenda os dois chamados da manhã: a Paula (RH) está bloqueada e o João (Comercial) esqueceu a senha.',
      steps: [
        `No ADUC, vá em <b>CafeBrasil › Usuarios › RH</b> e dê clique duplo na <b>Paula Martins</b>. Na aba ${B('Account')}, marque ${B('Unlock account')} › ${B('OK')}.`,
        `Teste: ${B('💻 Estação de trabalho')} › PC-PAULA › <code>paula.martins</code> / <code>${LAB_PASSWORD}</code>.`,
        `Em <b>Comercial</b>, botão direito no <b>João Silva</b> › ${B('Reset Password...')}. Digite uma senha provisória (ex.: <code>Temp@2026</code>) duas vezes e deixe marcado ${B('User must change password at next logon')} › ${B('OK')}.`,
        'Responda: quantas senhas erradas seguidas bloqueiam uma conta na Café Brasil?',
      ],
      cli: '<code>Search-ADAccount -LockedOut | Unlock-ADAccount</code> · <code>Set-ADAccountPassword joao.silva -Reset -NewPassword (ConvertTo-SecureString "Temp@2026" -AsPlainText -Force)</code>',
      tasks: [
        { text: 'Conta da Paula desbloqueada', check: (d) => !user(d, 'paula.martins').attrs.lockedOut },
        { text: 'A Paula consegue entrar (teste na Estação de trabalho)', check: (d, ctx) => logged(ctx, 'paula.martins') },
        { text: 'Senha do João resetada, com troca obrigatória no próximo logon', check: (d) => { const u = user(d, 'joao.silva'); return u.attrs.password !== LAB_PASSWORD && u.attrs.mustChange; } },
        answer('lockout-n', 'Quantas senhas erradas seguidas bloqueiam a conta?', 'um número', (a, d) => Number(a) === d.pwPolicy().lockoutThreshold, '5'),
      ],
      hints: [
        'O desbloqueio fica na aba Account da ficha da Paula, numa caixinha que só aparece quando ela está bloqueada.',
        'Reset Password… fica no botão direito do usuário. A senha provisória precisa ter 7+ caracteres com maiúscula, minúscula e número/símbolo.',
        'O número está na página 1 desta aula (Account lockout threshold) e também em Get-ADDefaultDomainPasswordPolicy.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'grupos', module: MOD, emoji: '👥', title: 'Grupos: escopo, tipo e a regra AGDLP', minutes: 20,
    pages: [
      {
        title: 'Por que grupos?',
        html: `
<p>Regra de ouro da administração: <b>nunca dê permissão direto para uma pessoa</b>. Dê para um <b>grupo</b> e coloque a pessoa no grupo.</p>
<p>Imagine a pasta do Financeiro com permissão para "Ana" e "Lucas". Entra a Fernanda: você precisa ir na pasta, no sistema, na impressora… e adicionar a Fernanda em cada lugar. Sai o Lucas: precisa lembrar de todos os lugares para tirar.</p>
<p>Agora com grupo: todos esses lugares dão permissão para o grupo <b>GG_Financeiro</b>. Entrou a Fernanda? Coloca ela no grupo. <b>Pronto</b>, ela ganha tudo de uma vez. Saiu o Lucas? Tira do grupo, e ele perde tudo de uma vez.</p>
<h3>🏷️ Tipo do grupo (Group type)</h3>
<table class="t">
<tr><th>Tipo</th><th>Serve para</th></tr>
<tr><td><b>Security</b> (segurança)</td><td>Dar permissões (pastas, GPOs, sistemas) <b>e</b> pode ser lista de e-mail. É o que você vai usar 95% das vezes.</td></tr>
<tr><td><b>Distribution</b> (distribuição)</td><td>Só lista de e-mail (ex.: "todos@"). <b>Não</b> serve para permissões.</td></tr>
</table>`,
        check: { q: 'A Fernanda entrou no Financeiro. Com grupos bem feitos, o que a TI faz?', options: ['Adiciona a Fernanda em cada pasta e sistema', 'Coloca a Fernanda no grupo GG_Financeiro', 'Copia a senha da Ana', 'Nada'], answer: 1, explain: 'Um clique, e ela herda tudo que o grupo tem.' },
      },
      {
        title: 'Escopo: Global, Domain Local e Universal',
        html: `
<p>Além do tipo, todo grupo tem um <b>escopo</b> (Group scope), que define <b>quem pode entrar</b> nele e <b>onde ele pode receber permissão</b>. Parece burocracia, mas é o que mantém AD grandes organizados.</p>
<table class="t">
<tr><th>Escopo</th><th>Pense nele como…</th><th>Pode conter</th><th>Uso típico</th></tr>
<tr><td><b>Global</b> (GG_)</td><td>"<b>quem são</b>" as pessoas</td><td>usuários, computadores e outros grupos <b>Global</b> do mesmo domínio</td><td>GG_Financeiro, GG_Comercial</td></tr>
<tr><td><b>Domain Local</b> (DL_)</td><td>"<b>o que pode</b>" fazer num recurso</td><td>quase tudo: usuários, grupos Global, Universal, outros Domain Local</td><td>DL_Financeiro_M (modificar a pasta)</td></tr>
<tr><td><b>Universal</b></td><td>grupo para florestas com vários domínios</td><td>usuários e grupos Global/Universal de qualquer domínio</td><td>empresas grandes</td></tr>
</table>
<h3>🚫 A regra que pega todo mundo</h3>
<p>Um grupo <b>Global não aceita</b> um grupo Domain Local dentro dele. Se tentar, o AD recusa. A ordem é sempre: pessoas → Global → Domain Local.</p>`,
        check: { q: 'Dá para colocar o grupo DL_Financeiro_M dentro do GG_Financeiro?', options: ['Sim', 'Não: um Global não aceita um Domain Local dentro', 'Só se for Distribution', 'Só pelo PowerShell'], answer: 1, explain: 'O contrário é que vale: o GG vai dentro do DL.' },
      },
      {
        title: 'AGDLP: a receita do bolo',
        html: `
<p>As boas práticas da Microsoft resumem tudo numa sigla:</p>
<div class="big-ip" style="font-size:1.25rem"><span class="net">A</span> → <span class="net">G</span> → <span class="host">DL</span> → P</div>
<table class="t">
<tr><th>Letra</th><th>Significa</th><th>Na Café Brasil</th></tr>
<tr><td><b>A</b></td><td><b>Accounts</b>: as contas das pessoas…</td><td>ana.souza, lucas.ferreira</td></tr>
<tr><td><b>G</b></td><td>…vão em grupos <b>Global</b> por função/setor…</td><td>GG_Financeiro</td></tr>
<tr><td><b>DL</b></td><td>…que vão em grupos <b>Domain Local</b> por recurso + nível de acesso…</td><td>DL_Financeiro_M (M = modificar)</td></tr>
<tr><td><b>P</b></td><td>…e só o DL recebe a <b>Permission</b> no recurso.</td><td>pasta \\\\FS01\\Financeiro: DL_Financeiro_M = Modify</td></tr>
</table>
<p>Por que tanta camada? Porque cada coisa muda num lugar só:</p>
<ul>
<li>Pessoa entrou/saiu do setor → mexe só no <b>GG</b>.</li>
<li>A Diretoria também precisa <b>ler</b> a pasta → cria <b>DL_Financeiro_R</b> e coloca o GG_Diretoria dentro (sem tocar na pasta de novo… quase, vamos ver no módulo 2).</li>
<li>Auditoria pergunta "quem pode mexer na pasta do Financeiro?" → olha os membros do <b>DL_Financeiro_M</b> (com <code>Get-ADGroupMember -Recursive</code> você vê as pessoas, atravessando o aninhamento).</li>
</ul>
<p>💡 <b>Membro efetivo</b>: a Ana não está <i>diretamente</i> no DL_Financeiro_M, mas como o GG_Financeiro está dentro dele, ela é membro "por tabela". Para permissões, isso conta igual.</p>`,
        check: { q: 'Na AGDLP, quem recebe a permissão na pasta?', options: ['As contas das pessoas', 'O grupo Global', 'O grupo Domain Local', 'O administrador'], answer: 2, explain: 'Só o DL aparece na lista de permissões do recurso.' },
      },
    ],
    quiz: [
      { q: 'Qual tipo de grupo serve para dar permissão em pasta?', options: ['Distribution', 'Security', 'Os dois', 'Nenhum'], answer: 1, explain: 'Distribution é só lista de e-mail.' },
      { q: 'O que a sigla AGDLP descreve?', options: ['Um protocolo de rede', 'A ordem de aninhamento: contas → Global → Domain Local → permissão', 'Um tipo de senha', 'Um relatório'], answer: 1, explain: 'Accounts, Global, Domain Local, Permissions.' },
      { q: 'A Ana está no GG_Financeiro, que está no DL_Financeiro_M. A Ana tem as permissões do DL?', options: ['Não, só membros diretos', 'Sim, é membro efetivo (por aninhamento)', 'Só se fizer logoff', 'Só se o grupo for Universal'], answer: 1, explain: 'O token de segurança dela inclui todos os grupos, diretos e aninhados.' },
    ],
    mission: {
      goal: 'Monte os grupos do Financeiro e do Comercial seguindo AGDLP, na OU Grupos.',
      steps: [
        `No ADUC, botão direito na OU <b>CafeBrasil › Grupos</b> › ${B('New')} › ${B('Group')}. Nome <code>GG_Financeiro</code>, scope ${B('Global')}, type ${B('Security')} › ${B('OK')}.`,
        `Repita para <code>GG_Comercial</code> (Global) e <code>DL_Financeiro_M</code> (scope ${B('Domain local')}).`,
        `Clique duplo no <b>GG_Financeiro</b> › aba ${B('Members')} › ${B('Add...')}: digite <code>ana.souza; lucas.ferreira</code> › ${B('Check Names')} › ${B('OK')}. Faça o mesmo no GG_Comercial com <code>joao.silva; pedro.santos</code>.`,
        `Abra o <b>DL_Financeiro_M</b> › ${B('Members')} › ${B('Add...')} › <code>GG_Financeiro</code>.`,
        '🧪 Experimente o contrário (colocar o DL dentro do GG) só para ver o AD recusar. Depois responda quantas pessoas são membros efetivos do DL_Financeiro_M.',
      ],
      cli: '<code>New-ADGroup GG_Financeiro -GroupScope Global -Path "OU=Grupos,OU=CafeBrasil,DC=cafebrasil,DC=local"</code> · <code>Add-ADGroupMember GG_Financeiro -Members ana.souza,lucas.ferreira</code> · <code>Get-ADGroupMember DL_Financeiro_M -Recursive</code>',
      tasks: [
        { text: 'GG_Financeiro (Global, Security) na OU Grupos com Ana e Lucas', check: (d) => { const g = group(d, 'GG_Financeiro'); return inOU(d, g, 'CafeBrasil/Grupos') && g.attrs.scope === 'Global' && g.attrs.category === 'Security' && isMember(d, g, user(d, 'ana.souza')) && isMember(d, g, user(d, 'lucas.ferreira')); } },
        { text: 'GG_Comercial (Global, Security) na OU Grupos com João e Pedro', check: (d) => { const g = group(d, 'GG_Comercial'); return inOU(d, g, 'CafeBrasil/Grupos') && g.attrs.scope === 'Global' && g.attrs.category === 'Security' && isMember(d, g, user(d, 'joao.silva')) && isMember(d, g, user(d, 'pedro.santos')); } },
        { text: 'DL_Financeiro_M (Domain Local) na OU Grupos, contendo o GG_Financeiro', check: (d) => { const g = group(d, 'DL_Financeiro_M'); return inOU(d, g, 'CafeBrasil/Grupos') && g.attrs.scope === 'DomainLocal' && isMember(d, g, group(d, 'GG_Financeiro')); } },
        answer('dl-count', 'Quantas pessoas são membros efetivos do DL_Financeiro_M?', 'um número', (a, d) => Number(a) === d.membersOf('DL_Financeiro_M', true).filter((m) => m.type === 'user').length, '2'),
      ],
      hints: [
        'O escopo e o tipo são escolhidos na própria janela New Object - Group (dois quadros com botões de opção).',
        'Na janela de Add…, separe vários nomes com ponto e vírgula e clique em Check Names: o nome fica sublinhado quando o AD encontra.',
        'Membros efetivos = as pessoas que chegam ao DL atravessando o aninhamento. Abra o GG_Financeiro e conte.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'computadores', module: MOD, emoji: '💻', title: 'Contas de computador', minutes: 14,
    pages: [
      {
        title: 'Computador também tem conta (e senha!)',
        html: `
<p>Quando um PC <b>entra no domínio</b> (o famoso "colocar a máquina no domínio"), o AD cria uma <b>conta de computador</b> para ele, por padrão no container <b>Computers</b>. Essa conta tem até senha, que o próprio PC troca sozinho a cada 30 dias, sem ninguém ver.</p>
<p>É com essa conta que o PC prova para o DC que ele é "da casa". Esse vínculo se chama <b>canal seguro</b> (secure channel) ou <b>relação de confiança</b>.</p>
<h3>😱 "A relação de confiança entre esta estação de trabalho e o domínio primário falhou"</h3>
<p>Todo técnico já viu essa mensagem. Ela aparece quando a conta do computador no AD foi <b>desabilitada, apagada ou resetada</b>, ou quando o PC voltou de um backup antigo com a senha de máquina velha. Ninguém consegue logar com conta de domínio naquele PC até ele ser recolocado no domínio.</p>
<p>Lição: <b>cuidado ao apagar ou desabilitar computadores</b>. Confira se a máquina realmente não existe mais.</p>
<h3>🧭 O que olhar numa conta de computador</h3>
<ul>
<li><b>Operating System</b>: Windows 11, Windows Server… (um "Windows 7" hoje é um alerta de segurança).</li>
<li><b>Last logon</b>: há quanto tempo o PC não fala com o domínio. PC parado há meses = provavelmente descartado.</li>
<li><b>Member Of</b>: grupos do computador (sim, computadores também entram em grupos).</li>
</ul>`,
        check: { q: 'Desabilitaram por engano a conta do PC-ANA no AD. O que acontece?', options: ['Nada', 'Ninguém consegue logar com conta de domínio no PC-ANA (relação de confiança falha)', 'Só a Ana perde a senha', 'O PC desliga'], answer: 1, explain: 'Sem a conta de máquina, o PC não prova ao DC que pertence ao domínio.' },
      },
      {
        title: 'Organizando: Computadores, Servidores e o ciclo de vida',
        html: `
<p>Assim como os usuários, os computadores não devem ficar no container padrão (lembra? <b>containers não recebem GPO</b>). E servidores devem ficar separados das estações, porque as políticas são bem diferentes (você não quer bloquear USB do servidor de backup, nem descanso de tela no servidor do ERP… ou quer? 😄).</p>
<table class="t">
<tr><th>OU</th><th>O que vai lá</th><th>GPOs típicas</th></tr>
<tr><td>CafeBrasil › <b>Computadores</b></td><td>PCs e notebooks (PC-*, NB-*)</td><td>bloquear USB, bloqueio de tela, antivírus</td></tr>
<tr><td>CafeBrasil › <b>Servidores</b></td><td>FS01 e outros servidores</td><td>atualizações controladas, auditoria</td></tr>
<tr><td>Domain Controllers</td><td>DCs (não mexa!)</td><td>Default Domain Controllers Policy</td></tr>
</table>
<h3>🔄 O ciclo de vida de um computador</h3>
<ol>
<li><b>Pré-criação</b> (pre-staging): a TI cria a conta <b>antes</b> da máquina chegar, já na OU certa (botão direito › ${B('New')} › ${B('Computer')}). Quando o técnico coloca o PC no domínio com aquele nome, ele já nasce no lugar certo e recebe as GPOs no primeiro boot.</li>
<li><b>Uso</b>: a conta fica lá, trocando a senha de máquina sozinha.</li>
<li><b>Aposentadoria</b>: o PC foi para o lixo eletrônico? Primeiro <b>desabilite</b> a conta (dá para voltar atrás se alguém reclamar). Algumas semanas depois, apague.</li>
</ol>
<p>💡 No ADUC, ${K('Ctrl')}+clique seleciona vários objetos. Com vários selecionados, o botão direito oferece ${B('Move...')} para todos de uma vez.</p>`,
        check: { q: 'O PC-ANTIGO (Windows 7) não aparece na rede há 7 meses. Qual o primeiro passo?', options: ['Apagar na hora', 'Desabilitar a conta (e apagar depois de um tempo)', 'Deixar como está', 'Resetar a senha dele'], answer: 1, explain: 'Desabilitar é reversível. Se ninguém reclamar, apague depois.' },
      },
    ],
    quiz: [
      { q: 'Onde caem os PCs que entram no domínio, se ninguém pré-criar a conta?', options: ['Na OU Computadores', 'No container Computers', 'Em Domain Controllers', 'Em lugar nenhum'], answer: 1, explain: 'No container padrão, que não recebe GPO. Por isso pré-criar ou mover depois.' },
      { q: 'O que é pre-staging?', options: ['Formatar o PC', 'Criar a conta do computador no AD antes de colocá-lo no domínio', 'Instalar o Windows', 'Trocar a senha'], answer: 1, explain: 'Assim ele já nasce na OU certa.' },
      { q: 'Por que separar Servidores de Computadores?', options: ['Por estética', 'Porque recebem políticas (GPOs) diferentes', 'Porque o AD exige', 'Para economizar licença'], answer: 1, explain: 'Bloqueios de estação não fazem sentido em servidor (e vice-versa).' },
    ],
    mission: {
      goal: 'Organize os computadores: estações na OU Computadores, o FS01 numa nova OU Servidores, desabilite o PC-ANTIGO e pré-crie o PC do Lucas.',
      steps: [
        `No ADUC, botão direito em <b>CafeBrasil</b> › ${B('New')} › ${B('Organizational Unit')}: <code>Servidores</code>.`,
        `Abra o container <b>Computers</b>. Botão direito no <b>FS01</b> › ${B('Move...')} › <b>CafeBrasil › Servidores</b>.`,
        `Selecione as estações com ${K('Ctrl')}+clique (PC-ANA, PC-JOAO, PC-MARIA, PC-PAULA, NB-DIRETOR, PC-BRUNO, PC-CARLA) › botão direito › ${B('Move...')} › <b>CafeBrasil › Computadores</b>.`,
        `Botão direito no <b>PC-ANTIGO</b> › ${B('Disable Account')}.`,
        `Botão direito na OU <b>Computadores</b> › ${B('New')} › ${B('Computer')}: <code>PC-LUCAS</code>.`,
      ],
      cli: '<code>Get-ADComputer -Filter "Name -like \'PC-*\'" -SearchBase "CN=Computers,DC=cafebrasil,DC=local" | Move-ADObject -TargetPath "OU=Computadores,OU=CafeBrasil,DC=cafebrasil,DC=local"</code>',
      tasks: [
        { text: 'OU Servidores (dentro de CafeBrasil) com o FS01', check: (d) => inOU(d, comp(d, 'FS01'), 'CafeBrasil/Servidores') },
        { text: 'As 7 estações na OU Computadores', check: (d) => ['PC-ANA', 'PC-JOAO', 'PC-MARIA', 'PC-PAULA', 'NB-DIRETOR', 'PC-BRUNO', 'PC-CARLA'].every((n) => inOU(d, comp(d, n), 'CafeBrasil/Computadores')) },
        { text: 'PC-ANTIGO desabilitado', check: (d) => comp(d, 'PC-ANTIGO')?.attrs.enabled === false },
        { text: 'Conta PC-LUCAS pré-criada na OU Computadores', check: (d) => inOU(d, comp(d, 'PC-LUCAS'), 'CafeBrasil/Computadores') },
      ],
      hints: [
        'Para selecionar vários, segure Ctrl e clique em cada um. Depois o botão direito vale para todos.',
        'O PC-ANTIGO pode ir para Computadores ou ficar em Computers, tanto faz: o importante é estar desabilitado.',
        'New › Computer fica no botão direito da OU Computadores. Só o nome já basta.',
      ],
    },
  },
];
