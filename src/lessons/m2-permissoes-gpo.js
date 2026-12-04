// Módulos 2 (Pastas e permissões) e 3 (Group Policy).
import { M, B, K, OU, user, group, ou, isMember, logged, can, rs, norm, answer } from './kit.js';
import { WELL_KNOWN } from '../core/directory.js';
import { LAB_PASSWORD } from '../core/lab.js';

const P = 'Pastas e permissões';
const G = 'Group Policy (GPO)';
const lc = (s) => String(s ?? '').toLowerCase();
const gpoNamed = (d, name) => Object.values(d.gpos).find((g) => lc(g.name) === lc(name));
const linkedAt = (d, name, path) => { const g = gpoNamed(d, name); const o = ou(d, path); return !!g && !!o && d.links.some((l) => l.gpo === g.guid && l.target === o.guid && l.enabled); };
const drive = (d, sam, letter) => rs(d, sam).driveMaps?.[letter];
const printer = (d, sam, path) => !!rs(d, sam).printers?.[path.toLowerCase()];

export const MODULE2 = [
  // =====================================================================
  {
    id: 'share-ntfs', module: P, emoji: '📁', title: 'Pastas compartilhadas: Share × NTFS', minutes: 20,
    pages: [
      {
        title: 'Compartilhar uma pasta na rede',
        html: `
<p>O <b>FS01</b> é o servidor de arquivos da Café Brasil. No disco <code>D:\\Dados</code> dele ficam as pastas de cada setor. Para alguém acessar uma pasta <b>pela rede</b>, ela precisa estar <b>compartilhada</b>.</p>
<p>Uma pasta compartilhada ganha um endereço de rede no formato <b>UNC</b>:</p>
<div class="big-ip" style="font-size:1.15rem">\\\\<span class="net">FS01</span>\\<span class="host">Financeiro</span></div>
<p>(duas barras + nome do servidor + barra + nome do compartilhamento). É esse caminho que a Ana digita no Explorer, ou que uma GPO transforma na unidade <code>F:</code> (módulo 3).</p>
<h3>🧱 Duas camadas de permissão</h3>
<p>Aqui está o ponto que confunde quase todo iniciante. Uma pasta compartilhada tem <b>duas</b> listas de permissão, independentes:</p>
<table class="t">
<tr><th></th><th>🌐 Permissões de compartilhamento (Share)</th><th>🗂️ Permissões NTFS (aba Security)</th></tr>
<tr><td>Valem quando…</td><td>alguém acessa <b>pela rede</b> (\\\\FS01\\…)</td><td><b>sempre</b>: pela rede e também logado no próprio servidor</td></tr>
<tr><td>Níveis</td><td>Read · Change · Full Control</td><td>Read · Modify · Full Control (e outros mais finos)</td></tr>
<tr><td>Onde</td><td>propriedades do compartilhamento</td><td>propriedades da pasta › Security</td></tr>
</table>
<p>A existente <code>\\\\FS01\\Publico</code> já é um exemplo: qualquer funcionário lê e grava nela.</p>`,
        check: { q: 'O que é \\\\FS01\\Financeiro?', options: ['Um usuário', 'O caminho de rede (UNC) do compartilhamento Financeiro no servidor FS01', 'Um grupo', 'Um registro de DNS'], answer: 1, explain: '\\\\servidor\\compartilhamento.' },
      },
      {
        title: 'Vale o mais restritivo',
        html: `
<p>Quando alguém acessa pela rede, o Windows calcula <b>as duas</b> camadas e aplica a <b>mais restritiva</b> (a menor):</p>
<table class="t">
<tr><th>Share</th><th>NTFS</th><th>Resultado pela rede</th></tr>
<tr><td>Full Control</td><td>Read</td><td><b>Read</b></td></tr>
<tr><td>Read</td><td>Modify</td><td><b>Read</b> (o share segurou)</td></tr>
<tr><td>Change</td><td>Modify</td><td><b>Modify</b></td></tr>
<tr><td>Full Control</td><td>(nada)</td><td><b>Acesso negado</b></td></tr>
</table>
<h3>✅ A prática recomendada</h3>
<p>Administrar permissão em dois lugares é pedir para errar. Por isso o padrão de mercado é:</p>
<ul>
<li><b>Share</b>: deixe aberto, por exemplo <b>Authenticated Users = Full Control</b> (ou Change). Ele só "deixa passar" pela rede.</li>
<li><b>NTFS</b>: é aqui que você controla <b>de verdade</b>, sempre com grupos <b>DL_</b> (AGDLP!): <code>DL_Financeiro_M = Modify</code>.</li>
</ul>
<p>Assim, para saber quem acessa a pasta, você olha um lugar só: a aba Security.</p>
<p>⚠️ <b>Full Control</b> no NTFS deixa a pessoa <b>mudar as permissões</b> da pasta (e se dar mais acesso, ou tirar o da TI). Usuário comum recebe <b>Modify</b> no máximo.</p>`,
        check: { q: 'Share = Read e NTFS = Modify. Pela rede, a Ana consegue gravar?', options: ['Sim', 'Não: vale o mais restritivo (Read)', 'Só arquivos pequenos', 'Depende do PC'], answer: 1, explain: 'O compartilhamento barrou a gravação.' },
      },
      {
        title: 'Testando: o "Effective Access"',
        html: `
<p>Configurou? Agora <b>prove</b> que funciona, antes do usuário descobrir. Três jeitos no laboratório:</p>
<ol>
<li>Nas propriedades do compartilhamento, aba ${B('Effective Access')}: escolha um usuário e veja o que ele consegue fazer e <b>por quê</b> (é a mesma ideia da aba Effective Access do Windows, em Security › Advanced).</li>
<li>Na ${B('💻 Estação de trabalho')}: faça logon como a pessoa e tente abrir a pasta para ler ou gravar.</li>
<li>No PowerShell: <code>Test-LabAccess -User ana.souza -Share Financeiro -Write</code> (comando do laboratório).</li>
</ol>
<p>O resultado considera <b>todos os grupos</b> da pessoa, inclusive os aninhados. É por isso que a Ana, que está só no GG_Financeiro, consegue gravar numa pasta que dá permissão para o DL_Financeiro_M: o GG está dentro do DL.</p>
<h3>🧩 O roteiro completo (que você vai fazer na missão)</h3>
<pre class="tree">Ana, Lucas  →  GG_Financeiro  →  DL_Financeiro_M  →  NTFS Modify em D:\\Dados\\Financeiro
                                                     Share: Authenticated Users = Full</pre>`,
        check: { q: 'O João (Comercial) não está em nenhum grupo do Financeiro. O Effective Access dele na pasta Financeiro dá…', options: ['Modify', 'Read', 'Nenhum acesso', 'Full Control'], answer: 2, explain: 'Nenhum grupo dele aparece no NTFS.' },
      },
    ],
    quiz: [
      { q: 'Qual camada de permissão vale também para quem está logado no próprio servidor?', options: ['Share', 'NTFS', 'As duas', 'Nenhuma'], answer: 1, explain: 'Share só vale pela rede; NTFS vale sempre.' },
      { q: 'Prática recomendada para as permissões de compartilhamento:', options: ['Uma entrada por pessoa', 'Aberto (ex.: Authenticated Users Full) e o controle real no NTFS', 'Everyone = Deny', 'Deixar sem nenhuma'], answer: 1, explain: 'Um lugar só para administrar: o NTFS.' },
      { q: 'Por que não dar Full Control no NTFS para usuários comuns?', options: ['Fica lento', 'Eles poderiam mudar as permissões da pasta', 'Não conseguem abrir arquivos', 'Gasta licença'], answer: 1, explain: 'Full Control inclui alterar permissões e tomar posse.' },
    ],
    mission: {
      goal: 'Crie o compartilhamento \\\\FS01\\Financeiro: só o pessoal do Financeiro (via DL_Financeiro_M) pode ler e gravar.',
      steps: [
        `Na barra de tarefas, abra ${B('🗄️ Pastas (FS01)')} (o FS01). Em ${M('Shares')}, clique ${B('Tasks › New Share...')}.`,
        `Share name <code>Financeiro</code>, local path <code>D:\\Dados\\Financeiro</code> › ${B('Next')}.`,
        `Em <b>Share permissions</b>, remova <i>Everyone</i> e adicione <code>Authenticated Users</code> com ${B('Full Control')}.`,
        `Em <b>NTFS permissions</b>, ${B('Add')} <code>DL_Financeiro_M</code> com ${B('Modify')} › ${B('Create')}.`,
        `Abra as propriedades do compartilhamento (clique duplo) › aba ${B('Effective Access')}: teste <code>ana.souza</code> e <code>joao.silva</code>.`,
      ],
      cli: '<code>New-SmbShare -Name Financeiro -Path D:\\Dados\\Financeiro -FullAccess "Authenticated Users"</code> · <code>icacls D:\\Dados\\Financeiro /grant "CAFEBRASIL\\DL_Financeiro_M:(OI)(CI)M"</code>',
      tasks: [
        { text: 'Compartilhamento Financeiro criado no FS01', check: (d) => !!d.shares.financeiro },
        { text: 'NTFS dá Modify para o DL_Financeiro_M (e não para pessoas diretamente)', check: (d) => { const s = d.shares.financeiro; const dl = group(d, 'DL_Financeiro_M'); return !!s && s.ntfs.some((e) => e.principal === dl?.guid && e.type === 'Allow' && ['M', 'F'].includes(e.rights)) && !s.ntfs.some((e) => d.get(e.principal)?.type === 'user'); } },
        { text: 'Ana e Lucas conseguem gravar na pasta', check: (d) => can(d, 'ana.souza', 'Financeiro', 'write') && can(d, 'lucas.ferreira', 'Financeiro', 'write') },
        { text: 'João (Comercial) não consegue nem ler', check: (d) => !!d.shares.financeiro && !can(d, 'joao.silva', 'Financeiro', 'read') },
        { text: 'Testar o acesso (Effective Access, Estação ou Test-LabAccess)', check: (d, ctx) => ctx.access.length > 0 },
      ],
      hints: [
        'Se a Ana não consegue gravar, confira as duas camadas: o Share precisa de Change ou Full, e o NTFS precisa de Modify.',
        'O grupo no NTFS é o DL_Financeiro_M (domain local). A Ana chega nele pelo GG_Financeiro.',
        'Errou no assistente? Clique duplo no compartilhamento para corrigir as permissões nas abas Share Permissions e Security.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'permissoes', module: P, emoji: '🛂', title: 'Permissão efetiva, Deny e menor privilégio', minutes: 18,
    pages: [
      {
        title: 'A soma das permissões e o poder do Deny',
        html: `
<p>Uma pessoa geralmente está em vários grupos. A permissão dela numa pasta é a <b>soma</b> de tudo que os grupos dela recebem:</p>
<div class="lab-map">Ana está em <b>Domain Users</b> (Read) e em <b>DL_Financeiro_M</b> (Modify) → efetivo: <b>Modify</b>.</div>
<p>A exceção é o <b>Deny</b> (negar). Uma entrada <b>Deny</b> vence qualquer Allow. Se um grupo seu está com Deny, não adianta outro grupo dar Full Control.</p>
<h3>💣 Por que o Deny é perigoso</h3>
<p>Problema de hoje: alguém liberou <b>leitura para Domain Users</b> na pasta do Financeiro ("o Diretor reclamou que não conseguia abrir"). Resultado: <b>todo mundo</b> da empresa lê os salários. 😱</p>
<p>Um administrador apressado pensa: "fácil, coloco <b>Deny para Domain Users</b>". Mas <b>todos</b> os usuários estão em Domain Users… inclusive a Ana e o Lucas. O Deny vence, e o Financeiro perde acesso à própria pasta.</p>
<p>✅ A forma certa: <b>remover</b> a entrada errada (sem Allow, não há acesso) e dar ao Diretor um acesso <b>específico</b>. Deny só se usa em casos cirúrgicos (um grupo pequeno, bem definido).</p>`,
        check: { q: 'Colocar Deny Read para "Domain Users" na pasta do Financeiro…', options: ['Bloqueia só quem não é do Financeiro', 'Bloqueia todo mundo, inclusive o Financeiro', 'Não faz nada', 'Só vale pela rede'], answer: 1, explain: 'Todos estão em Domain Users, e Deny vence Allow.' },
      },
      {
        title: 'Níveis de acesso, herança e menor privilégio',
        html: `
<table class="t">
<tr><th>NTFS</th><th>Pode…</th><th>Para quem</th></tr>
<tr><td><b>Read & execute</b> (RX)</td><td>abrir e copiar arquivos</td><td>quem só consulta (Diretoria no Financeiro)</td></tr>
<tr><td><b>Modify</b> (M)</td><td>ler, criar, alterar e apagar arquivos</td><td>quem trabalha na pasta</td></tr>
<tr><td><b>Full Control</b> (F)</td><td>tudo isso + <b>mudar permissões</b> e tomar posse</td><td>só administradores</td></tr>
</table>
<h3>🌳 Herança</h3>
<p>Permissões NTFS <b>descem</b> para as subpastas e arquivos. No <code>icacls</code> isso aparece como <code>(OI)(CI)</code>: Object Inherit (vale para arquivos) e Container Inherit (vale para subpastas). Por isso você configura na pasta "mãe" e não precisa repetir em cada subpasta.</p>
<h3>🤏 Menor privilégio</h3>
<p>Princípio de ouro de segurança: cada um recebe <b>o mínimo necessário</b> para trabalhar. A Diretoria precisa ver os relatórios do Financeiro? Então <b>ler</b>, não modificar. Se a conta do Diretor for invadida, o estrago é menor.</p>
<p>Seguindo AGDLP, o pedido da Diretoria vira:</p>
<pre class="tree">Roberto → GG_Diretoria → DL_Financeiro_R → NTFS Read & execute</pre>`,
        check: { q: 'Qual nível NTFS a Diretoria deve ter na pasta do Financeiro, se só precisa consultar?', options: ['Full Control', 'Modify', 'Read & execute', 'Deny'], answer: 2, explain: 'Menor privilégio: só leitura.' },
      },
    ],
    quiz: [
      { q: 'Ana está em um grupo com Allow Modify e em outro com Deny Read. Resultado?', options: ['Modify', 'Read', 'Acesso negado', 'Full Control'], answer: 2, explain: 'Deny vence Allow.' },
      { q: 'O que significa (OI)(CI) no icacls?', options: ['Ordem de instalação', 'A permissão é herdada por arquivos e subpastas', 'Only Interactive', 'Criptografado'], answer: 1, explain: 'Object Inherit + Container Inherit.' },
      { q: 'Menor privilégio significa…', options: ['Dar Full Control para evitar chamados', 'Cada um recebe só o necessário', 'Ninguém acessa nada', 'Só o admin trabalha'], answer: 1, explain: 'Limita o estrago de erros e invasões.' },
    ],
    mission: {
      goal: 'Corrija a pasta do Financeiro: tire a leitura de "todo mundo" e dê à Diretoria só leitura, pelo caminho AGDLP.',
      steps: [
        `No ADUC, em <b>CafeBrasil › Grupos</b>, crie o grupo <code>DL_Financeiro_R</code> (${B('Domain local')}, Security) e coloque o <b>GG_Diretoria</b> como membro.`,
        `Em ${B('🗄️ Pastas (FS01)')}, clique duplo em <b>Financeiro</b> › aba ${B('Security')}: selecione <b>Domain Users</b> › ${B('Remove')}. (Não use Deny!)`,
        `Ainda em Security: ${B('Add')} › <code>DL_Financeiro_R</code> com ${B('Read & execute')} › ${B('OK')}.`,
        `Aba ${B('Effective Access')}: confira <code>roberto.alves</code> (ler sim, gravar não), <code>joao.silva</code> (nada) e <code>ana.souza</code> (gravar).`,
      ],
      cli: '<code>icacls D:\\Dados\\Financeiro /remove "CAFEBRASIL\\Domain Users"</code> · <code>icacls D:\\Dados\\Financeiro /grant "CAFEBRASIL\\DL_Financeiro_R:(OI)(CI)RX"</code>',
      tasks: [
        { text: 'DL_Financeiro_R (Domain Local) com o GG_Diretoria dentro', check: (d) => { const g = group(d, 'DL_Financeiro_R'); return g?.attrs.scope === 'DomainLocal' && isMember(d, g, group(d, 'GG_Diretoria')); } },
        { text: 'Ninguém fora do Financeiro/Diretoria lê a pasta (João não lê)', check: (d) => !can(d, 'joao.silva', 'Financeiro', 'read') && !can(d, 'maria.lima', 'Financeiro', 'read') },
        { text: 'Roberto (Diretoria) lê, mas não grava', check: (d) => can(d, 'roberto.alves', 'Financeiro', 'read') && !can(d, 'roberto.alves', 'Financeiro', 'write') },
        { text: 'Ana continua gravando (sem Deny atrapalhando)', check: (d) => can(d, 'ana.souza', 'Financeiro', 'write') },
        { text: 'Nenhuma entrada para Domain Users / Everyone / Authenticated Users no NTFS', check: (d) => { const wide = [d.find('Domain Users', ['group'])?.guid, WELL_KNOWN.EVERYONE.guid, WELL_KNOWN.AUTH.guid]; return !d.shares.financeiro.ntfs.some((e) => wide.includes(e.principal)); } },
      ],
      hints: [
        'Se a Ana perdeu acesso, provavelmente você colocou Deny para Domain Users. Remova essa entrada.',
        'A Diretoria entra pelo GG_Diretoria dentro do DL_Financeiro_R. O GG_Diretoria já existe (o Roberto está nele).',
        'Read & execute é o nível de leitura. Modify já permite gravar.',
      ],
    },
  },
];

export const MODULE3 = [
  // =====================================================================
  {
    id: 'gpo-intro', module: G, emoji: '📜', title: 'O que é uma GPO (e a ordem LSDOU)', minutes: 20,
    pages: [
      {
        title: 'Configurar 50 PCs com um clique',
        html: `
<p>Uma <b>GPO</b> (Group Policy Object, objeto de política de grupo) é um <b>pacote de configurações</b> que o controlador de domínio distribui sozinho para os computadores e usuários. Exemplos do mundo real:</p>
<ul>
<li>🖼️ Papel de parede padrão da empresa</li>
<li>🗂️ Unidade <code>F:</code> apontando para a pasta do setor</li>
<li>🚫 Bloquear pendrive, Painel de Controle ou o Prompt de Comando</li>
<li>🔒 Bloquear a tela depois de 10 minutos parado</li>
<li>🔑 Exigir senhas fortes</li>
</ul>
<h3>🧩 Duas metades em cada GPO</h3>
<table class="t">
<tr><th></th><th>Computer Configuration</th><th>User Configuration</th></tr>
<tr><td>Vale para…</td><td><b>computadores</b> que estão na OU vinculada</td><td><b>usuários</b> que estão na OU vinculada</td></tr>
<tr><td>Aplica quando…</td><td>o PC liga (e a cada ~90 min)</td><td>a pessoa faz logon (e a cada ~90 min)</td></tr>
<tr><td>Exemplos</td><td>USB, bloqueio de tela, firewall do Windows</td><td>papel de parede, unidades, Painel de Controle</td></tr>
</table>
<p>Para forçar a aplicação na hora, no PC: <code>gpupdate /force</code>. (No laboratório, as políticas já valem no próximo logon de teste.)</p>`,
        check: { q: 'Uma configuração de papel de parede fica em qual metade da GPO?', options: ['Computer Configuration', 'User Configuration', 'Nas duas', 'Em nenhuma'], answer: 1, explain: 'Papel de parede é por pessoa: User Configuration.' },
      },
      {
        title: 'O vínculo (link): onde a GPO vale',
        html: `
<p>Criar uma GPO não faz nada sozinho. Ela só começa a valer quando é <b>vinculada</b> (linked) a um lugar: o <b>domínio</b> inteiro ou uma <b>OU</b>. A partir daí, vale para os objetos daquela OU <b>e de todas as OUs abaixo</b> dela (herança).</p>
<p>A ferramenta é o <b>Group Policy Management</b> (GPMC), em ${M('Tools › Group Policy Management')}:</p>
<ul>
<li>📦 <b>Group Policy Objects</b>: a "estante" com todas as GPOs que existem.</li>
<li>🔗 Embaixo de cada OU aparecem os <b>atalhos</b> (links) das GPOs vinculadas a ela.</li>
<li>Botão direito numa OU › ${B('Create a GPO in this domain, and Link it here...')}: cria e já vincula.</li>
<li>Botão direito numa GPO › ${B('Edit...')}: abre o <b>Group Policy Management Editor</b>, onde ficam as configurações.</li>
</ul>
<p>Hoje já existe a <b>Default Domain Policy</b>, vinculada ao domínio (vale para todo mundo), e uma GPO "Teste GPO Bruno" que o estagiário criou e nunca vinculou (não vale para ninguém).</p>`,
        check: { q: 'A GPO "Teste GPO Bruno" existe, mas não tem vínculo. Ela se aplica a quem?', options: ['A todos', 'Só ao Bruno', 'A ninguém', 'Aos computadores'], answer: 2, explain: 'Sem link, a GPO só ocupa espaço.' },
      },
      {
        title: 'LSDOU: quem vence quando duas GPOs discordam',
        html: `
<p>Um usuário pode receber várias GPOs: a do domínio, a da OU CafeBrasil, a da OU Usuarios, a da OU Financeiro… A ordem de aplicação tem nome: <b>LSDOU</b>.</p>
<div class="big-ip" style="font-size:1.2rem">L → S → D → <span class="host">OU (pai → filho)</span></div>
<ol>
<li><b>L</b>ocal: a política local do próprio PC</li>
<li><b>S</b>ite: o site do AD (localização física)</li>
<li><b>D</b>omain: as vinculadas ao domínio</li>
<li><b>OU</b>: das OUs mais de cima para as mais de baixo</li>
</ol>
<p>Cada GPO aplicada pode <b>sobrescrever</b> a anterior. Então, em caso de conflito, <b>vence a última</b>: a mais próxima do objeto. Se a GPO do domínio diz "papel de parede azul" e a da OU Financeiro diz "verde", o Financeiro fica verde.</p>
<p>Dentro da mesma OU, vence a de <b>Link Order 1</b> (a primeira da lista).</p>
<h3>🔍 gpresult: "quais GPOs eu recebi?"</h3>
<p>No PC do usuário, <code>gpresult /r</code> mostra as GPOs aplicadas e as que foram <b>filtradas</b> (e por quê). No laboratório, rode no PowerShell <code>gpresult /r /user maria.lima /s PC-MARIA</code> ou use o botão <b>gpresult</b> da Estação de trabalho.</p>`,
        check: { q: 'Domínio: fundo azul. OU Usuarios: fundo verde. Qual fundo a Maria (na OU Marketing, dentro de Usuarios) recebe?', options: ['Azul', 'Verde', 'Nenhum', 'Os dois alternando'], answer: 1, explain: 'LSDOU: a OU vem depois do domínio, então ela vence.' },
      },
    ],
    quiz: [
      { q: 'O que significa LSDOU?', options: ['Local, Site, Domain, OU: a ordem de aplicação das GPOs', 'Um tipo de grupo', 'Um protocolo', 'Um comando'], answer: 0, explain: 'E a última aplicada vence em conflito.' },
      { q: 'Uma GPO sem vínculo…', options: ['Vale para todos', 'Não se aplica a ninguém', 'Vale só para admins', 'Vale para computadores'], answer: 1, explain: 'O link é o que diz onde ela vale.' },
      { q: 'Qual comando mostra as GPOs aplicadas a um usuário?', options: ['ipconfig', 'gpresult /r', 'nslookup', 'whoami /all'], answer: 1, explain: 'gpresult /r (resumo) ou /h relatorio.html.' },
    ],
    mission: {
      goal: 'Crie a GPO "Papel de parede" com o fundo da empresa, vincule à OU Usuarios e confira com gpresult que a Maria recebe.',
      steps: [
        `Abra ${B('📜 GPOs (GPMC)')}. Expanda <b>cafebrasil.local › CafeBrasil</b>, botão direito em <b>Usuarios</b> › ${B('Create a GPO in this domain, and Link it here...')} › nome <code>Papel de parede</code>.`,
        `Botão direito na GPO › ${B('Edit...')}. Vá em ${M('User Configuration › Policies › Administrative Templates › Desktop › Desktop')}.`,
        `Clique duplo em <b>Desktop Wallpaper</b> › ${B('Enabled')} › Wallpaper Name: <code>\\\\FS01\\Publico\\papel-de-parede.jpg</code> › ${B('OK')}.`,
        `Confira: PowerShell <code>gpresult /r /user maria.lima /s PC-MARIA</code> (ou logon da Maria na Estação de trabalho › botão ${B('gpresult')}).`,
        'Responda a sigla da ordem de aplicação das GPOs.',
      ],
      cli: '<code>New-GPO "Papel de parede" | New-GPLink -Target "OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"</code>',
      tasks: [
        { text: 'GPO "Papel de parede" com o Desktop Wallpaper configurado', check: (d) => !!gpoNamed(d, 'Papel de parede')?.settings.user.wallpaper },
        { text: 'Vinculada (e habilitada) na OU Usuarios', check: (d) => linkedAt(d, 'Papel de parede', 'CafeBrasil/Usuarios') },
        { text: 'A Maria (Marketing) recebe o papel de parede', check: (d) => !!rs(d, 'maria.lima').wallpaper },
        { text: 'Conferir com gpresult', check: (d, ctx) => ctx.gpresults.length > 0 },
        answer('lsdou', 'Qual a sigla da ordem de aplicação das GPOs?', '5 letras', (a) => norm(a) === 'lsdou', 'LSDOU'),
      ],
      hints: [
        'Se você criou a GPO pelo container "Group Policy Objects", ela ainda não tem vínculo: botão direito em Usuarios › Link an Existing GPO…',
        'Papel de parede é configuração de USUÁRIO: User Configuration › Policies › Administrative Templates › Desktop › Desktop.',
        'A Maria só recebe se estiver numa OU abaixo de Usuarios (ela está em Usuarios › Marketing).',
      ],
    },
  },

  // =====================================================================
  {
    id: 'gpo-drives', module: G, emoji: '🗂️', title: 'Mapear unidades de rede por GPO', minutes: 16,
    pages: [
      {
        title: 'Policies × Preferences',
        html: `
<p>Dentro do editor de GPO existem dois "mundos":</p>
<table class="t">
<tr><th></th><th>🔒 Policies</th><th>⚙️ Preferences</th></tr>
<tr><td>O que faz</td><td><b>Impõe</b> uma regra; a opção fica cinza para o usuário</td><td><b>Configura</b> algo no Windows (como se alguém fizesse à mão)</td></tr>
<tr><td>Se tirar a GPO</td><td>a regra some</td><td>em geral, o que foi configurado fica</td></tr>
<tr><td>Exemplos</td><td>bloquear Painel de Controle, papel de parede</td><td><b>mapear unidades</b>, impressoras, atalhos</td></tr>
</table>
<h3>🗂️ Drive Maps</h3>
<p>Em ${M('User Configuration › Preferences › Windows Settings › Drive Maps')}, cada item tem:</p>
<ul>
<li><b>Action</b>: <i>Create</i> (cria), <i>Replace</i> (apaga e recria), <b>Update</b> (cria ou atualiza; o mais usado), <i>Delete</i>.</li>
<li><b>Location</b>: o caminho UNC (<code>\\\\FS01\\Publico</code>).</li>
<li><b>Label as</b>: o nome que aparece no "Este Computador".</li>
<li><b>Drive Letter</b>: a letra (P:, F:…).</li>
</ul>`,
        check: { q: 'Mapear a unidade F: é uma Policy ou uma Preference?', options: ['Policy', 'Preference', 'Nenhuma das duas', 'Uma permissão NTFS'], answer: 1, explain: 'Drive Maps ficam em Preferences.' },
      },
      {
        title: 'Item-level targeting: uma GPO, vários públicos',
        html: `
<p>Todo mundo precisa da <code>P:</code> (Público), mas só o Financeiro precisa da <code>F:</code>. Dá para fazer duas GPOs… ou uma só, usando <b>Item-level targeting</b> (direcionamento por item): cada mapeamento tem um filtro próprio, por exemplo <i>"só se o usuário for membro do grupo GG_Financeiro"</i>.</p>
<pre class="tree">GPO "Mapear unidades"  (vinculada em Usuarios)
├─ P: → \\\\FS01\\Publico        (todos)
└─ F: → \\\\FS01\\Financeiro     (targeting: membro de GG_Financeiro)</pre>
<p>Repare que o grupo usado é o <b>GG</b> (quem é a pessoa). O mapeamento só <b>mostra o caminho</b>; quem decide se ela entra na pasta continua sendo a permissão NTFS (DL_Financeiro_M). Mapear F: para o João não daria acesso nenhum, só um ícone que dá erro ao abrir.</p>
<h3>✔️ Teste</h3>
<p>Faça logon da Ana na Estação de trabalho: em "Este Computador" devem aparecer P: e F:. O João deve ver só a P:.</p>`,
        check: { q: 'Mapear a F: para o João dá acesso à pasta Financeiro?', options: ['Sim', 'Não: quem decide o acesso é a permissão NTFS', 'Só leitura', 'Só se ele reiniciar'], answer: 1, explain: 'Mapear é só um atalho. Permissão é outra coisa.' },
      },
    ],
    quiz: [
      { q: 'Qual Action de Drive Map cria a unidade ou atualiza se já existir?', options: ['Create', 'Replace', 'Update', 'Delete'], answer: 2, explain: 'Update é o padrão mais seguro.' },
      { q: 'Item-level targeting serve para…', options: ['Aplicar um item da GPO só para quem atende um filtro (ex.: grupo)', 'Bloquear a GPO', 'Mudar a ordem LSDOU', 'Criptografar o mapeamento'], answer: 0, explain: 'Um item, um filtro.' },
      { q: 'O mapeamento de unidade fica em qual metade da GPO?', options: ['Computer Configuration', 'User Configuration', 'Nas duas', 'No DNS'], answer: 1, explain: 'É por pessoa: User Configuration › Preferences.' },
    ],
    mission: {
      goal: 'Crie a GPO "Mapear unidades": P: para todos e F: só para o GG_Financeiro. Vincule em Usuarios e confira no logon da Ana.',
      steps: [
        `No GPMC, botão direito em <b>Usuarios</b> › ${B('Create a GPO in this domain, and Link it here...')} › <code>Mapear unidades</code>. Depois ${B('Edit...')}.`,
        `${M('User Configuration › Preferences › Windows Settings › Drive Maps')} › ${B('New › Mapped Drive')}: Action ${B('Update')}, Location <code>\\\\FS01\\Publico</code>, Label <code>Publico</code>, letra <b>P</b> › ${B('OK')}.`,
        `Outro ${B('New › Mapped Drive')}: <code>\\\\FS01\\Financeiro</code>, letra <b>F</b>, e em ${B('Item-level targeting')} escolha o grupo <code>GG_Financeiro</code>.`,
        `${B('💻 Estação de trabalho')}: logon da Ana no PC-ANA e confira as unidades. Se quiser, teste o João também (a senha dele foi resetada no capítulo 4).`,
      ],
      cli: '<code>Set-LabGPDriveMap -Name "Mapear unidades" -Letter F -Path \\\\FS01\\Financeiro -TargetGroup GG_Financeiro</code> (comando do laboratório; no Windows real isso é feito pelo editor)',
      tasks: [
        { text: 'GPO "Mapear unidades" vinculada na OU Usuarios', check: (d) => linkedAt(d, 'Mapear unidades', 'CafeBrasil/Usuarios') },
        { text: 'Todos recebem P: → \\\\FS01\\Publico (ex.: Maria)', check: (d) => lc(drive(d, 'maria.lima', 'P')?.path) === '\\\\fs01\\publico' },
        { text: 'Ana recebe F: → \\\\FS01\\Financeiro, e o João não', check: (d) => lc(drive(d, 'ana.souza', 'F')?.path) === '\\\\fs01\\financeiro' && !drive(d, 'joao.silva', 'F') },
        { text: 'Logon da Ana testado na Estação de trabalho', check: (d, ctx) => logged(ctx, 'ana.souza') },
      ],
      hints: [
        'Se o João também recebe F:, faltou o item-level targeting no mapeamento da F:.',
        'A letra vai sem dois-pontos no campo de letra; o caminho começa com duas barras: \\\\FS01\\Financeiro',
        `A senha da Ana é ${LAB_PASSWORD}.`,
      ],
    },
  },

  // =====================================================================
  {
    id: 'gpo-bloqueios', module: G, emoji: '🚫', title: 'Bloqueios: USB, Painel de Controle e CMD', minutes: 16,
    pages: [
      {
        title: 'O erro mais comum com GPO',
        html: `
<p>Pedido do gerente: <i>"bloqueia o pendrive de todo mundo"</i>. O técnico cria a GPO, configura <b>Removable Storage: Deny all access</b> (que fica em <b>Computer</b> Configuration), vincula na OU <b>Usuarios</b>… e nada acontece. Por quê?</p>
<p>Porque a parte <b>Computer Configuration</b> só se aplica a <b>computadores</b> que estão na OU vinculada. Na OU Usuarios só há <b>usuários</b>. A metade de computador daquela GPO não tem a quem se aplicar.</p>
<table class="t">
<tr><th>Configuração</th><th>Metade</th><th>Vincule em…</th></tr>
<tr><td>Bloquear USB</td><td>Computer</td><td>OU <b>Computadores</b></td></tr>
<tr><td>Bloquear a tela após 10 min</td><td>Computer</td><td>OU <b>Computadores</b></td></tr>
<tr><td>Proibir Painel de Controle</td><td>User</td><td>OU <b>Usuarios</b></td></tr>
<tr><td>Proibir Prompt de Comando</td><td>User</td><td>OU <b>Usuarios</b></td></tr>
</table>
<p>💡 Por isso, nas empresas, é comum ter GPOs "de computador" e GPOs "de usuário" separadas, cada uma vinculada na sua OU. (Existe um recurso avançado, o <i>loopback processing</i>, para casos especiais como laboratórios e quiosques, mas fica para depois.)</p>`,
        check: { q: 'A GPO com "bloquear USB" (Computer Configuration) foi vinculada em Usuarios. O USB fica bloqueado?', options: ['Sim', 'Não: a parte de computador só vale para computadores na OU', 'Só para admins', 'Só depois de reiniciar'], answer: 1, explain: 'Tem que vincular onde os computadores estão.' },
      },
      {
        title: 'Administrative Templates: os "interruptores" do Windows',
        html: `
<p>A maioria das políticas fica em <b>Administrative Templates</b>. Cada uma tem três estados, e o terceiro confunde:</p>
<table class="t">
<tr><th>Estado</th><th>Significa</th></tr>
<tr><td><b>Not Configured</b></td><td>a GPO não opina (vale o que vier de outra GPO, ou o padrão do Windows)</td></tr>
<tr><td><b>Enabled</b></td><td>liga a política (lê-se o <i>nome</i> da política: "Prevent access to the command prompt" + Enabled = <b>bloqueia</b> o CMD)</td></tr>
<tr><td><b>Disabled</b></td><td>desliga explicitamente (útil para desfazer o que outra GPO ligou)</td></tr>
</table>
<p>⚠️ Leia o nome com atenção: muitas políticas são escritas "ao contrário". <b>Enabled</b> em "Prohibit access to Control Panel" significa <b>proibir</b>.</p>
<h3>⏱️ Bloqueio de tela por inatividade</h3>
<p>Em ${M('Computer Configuration › Policies › Windows Settings › Security Settings › Local Policies › Security Options')}, a política <b>Interactive logon: Machine inactivity limit</b> bloqueia o PC depois de X <b>segundos</b> parado (600 = 10 minutos). Clássico de auditoria: ninguém deixa o PC aberto ao sair para o café.</p>
<p>Por trás, quase toda política de Administrative Templates é só um valor no <b>registro</b> do Windows. É por isso que no PowerShell elas são feitas com <code>Set-GPRegistryValue</code>.</p>`,
        check: { q: '"Prohibit access to Control Panel" = Enabled significa…', options: ['O Painel fica liberado', 'O Painel fica proibido', 'Nada muda', 'O usuário escolhe'], answer: 1, explain: 'Enabled liga a política, e a política é "proibir".' },
      },
    ],
    quiz: [
      { q: 'Bloqueio de USB fica em…', options: ['User Configuration', 'Computer Configuration', 'Preferences › Drive Maps', 'No ADUC'], answer: 1, explain: 'É uma configuração da máquina.' },
      { q: '"Not Configured" significa…', options: ['Desligado', 'A GPO não opina sobre aquilo', 'Ligado', 'Erro'], answer: 1, explain: 'Fica valendo o que outra GPO ou o padrão definir.' },
      { q: 'Machine inactivity limit = 600 significa…', options: ['600 minutos', '10 minutos (600 segundos)', '600 tentativas', '6 horas'], answer: 1, explain: 'O valor é em segundos.' },
    ],
    mission: {
      goal: 'Duas GPOs: "Seguranca - Estacoes" (USB bloqueado e tela bloqueando em 10 min, nos computadores) e "Usuarios - Restricoes" (sem Painel de Controle e sem CMD, nos usuários).',
      steps: [
        `GPMC › botão direito em <b>Computadores</b> › ${B('Create a GPO in this domain, and Link it here...')} › <code>Seguranca - Estacoes</code> › ${B('Edit...')}.`,
        `${M('Computer Configuration › Policies › Administrative Templates › System › Removable Storage Access')} › <b>All Removable Storage classes: Deny all access</b> = ${B('Enabled')}.`,
        `${M('Computer Configuration › … › Security Options')} › <b>Interactive logon: Machine inactivity limit</b> = <code>600</code>.`,
        `Botão direito em <b>Usuarios</b> › crie e vincule <code>Usuarios - Restricoes</code> › ${B('Edit...')}: em ${M('User Configuration › Policies › Administrative Templates')}, <b>Control Panel › Prohibit access to Control Panel</b> = Enabled e <b>System › Prevent access to the command prompt</b> = Enabled.`,
        `Teste na ${B('💻 Estação de trabalho')}: logon da Maria no PC-MARIA e tente abrir o Painel, o CMD e um pendrive.`,
      ],
      cli: '<code>Set-GPRegistryValue -Name "Seguranca - Estacoes" -Key "HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices" -ValueName Deny_All -Type DWord -Value 1</code>',
      tasks: [
        { text: 'USB bloqueado no PC-ANA e no PC-JOAO', check: (d) => rs(d, 'PC-ANA').usbBlock === true && rs(d, 'PC-JOAO').usbBlock === true },
        { text: 'PC-MARIA bloqueia a tela em até 10 minutos (600 s)', check: (d) => { const v = Number(rs(d, 'PC-MARIA').screenLock); return v > 0 && v <= 600; } },
        { text: 'Maria sem acesso ao Painel de Controle', check: (d) => rs(d, 'maria.lima').noControlPanel === true },
        { text: 'Maria sem acesso ao Prompt de Comando', check: (d) => rs(d, 'maria.lima').noCmd === true },
      ],
      hints: [
        'USB e bloqueio de tela são de COMPUTADOR: a GPO precisa estar vinculada na OU Computadores (onde estão os PCs).',
        'Painel de Controle e CMD são de USUÁRIO: vincule na OU Usuarios.',
        'Use os nomes das GPOs exatamente como pedido não é obrigatório, mas ajuda nos próximos capítulos.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'gpo-heranca', module: G, emoji: '🧬', title: 'Block Inheritance, Enforced e filtro de segurança', minutes: 22,
    pages: [
      {
        title: 'Herança: o que vem de cima desce',
        html: `
<p>Uma GPO vinculada em <b>Usuarios</b> vale para todas as OUs abaixo: Financeiro, Comercial, Marketing… e <b>TI</b>. Isso é a <b>herança</b>, e quase sempre é o que você quer.</p>
<p>Problema de hoje: o <b>Bruno (TI)</b> abriu chamado. A GPO "Usuarios - Restricoes" bloqueou o Prompt de Comando dele, e a TI <b>precisa</b> do CMD para trabalhar.</p>
<h3>🧱 Block Inheritance (bloquear herança)</h3>
<p>Botão direito numa OU › ${B('Block Inheritance')}: aquela OU <b>para de receber</b> as GPOs vinculadas acima dela. Só valem as vinculadas nela mesma (e abaixo).</p>
<p>Resolve o CMD do Bruno… mas tem efeito colateral: ele também perde o <b>papel de parede</b> e a <b>unidade P:</b>, que vinham da OU Usuarios. 😬</p>
<p>No GPMC, a OU bloqueada ganha um ícone de alerta (❗), e a aba ${B('Group Policy Inheritance')} mostra exatamente o que ela está recebendo.</p>`,
        check: { q: 'Bloquear herança na OU TI faz o quê?', options: ['Apaga as GPOs', 'A OU TI deixa de receber as GPOs vinculadas acima dela', 'Bloqueia os usuários da TI', 'Aplica só a GPO do domínio'], answer: 1, explain: 'Tudo que vem de cima é cortado (exceto o que for Enforced).' },
      },
      {
        title: 'Enforced: "isso vale para todo mundo, ponto"',
        html: `
<p>Algumas GPOs são obrigatórias para todos, sem exceção. Para elas existe a opção <b>Enforced</b> (imposta), marcada no <b>link</b> (botão direito no link › ${B('Enforced')}):</p>
<ul>
<li>✅ <b>Atravessa</b> o Block Inheritance.</li>
<li>✅ <b>Vence</b> conflitos com GPOs de OUs abaixo (inverte a regra do "último vence").</li>
</ul>
<p>Solução elegante para o Bruno:</p>
<ol>
<li>Block Inheritance na OU <b>TI</b> → ele perde as restrições ✅ (e perde também o resto…)</li>
<li>Marcar <b>Enforced</b> no link da GPO <b>Mapear unidades</b> em Usuarios → a P: volta para ele ✅, porque Enforced passa pelo bloqueio.</li>
</ol>
<p>⚠️ Use Enforced com moderação. Se tudo for Enforced, ninguém entende mais o que vale onde.</p>`,
        check: { q: 'Uma GPO com link Enforced numa OU de cima passa por um Block Inheritance abaixo?', options: ['Sim', 'Não', 'Só a parte de computador', 'Só às segundas'], answer: 0, explain: 'É exatamente para isso que o Enforced existe.' },
      },
      {
        title: 'Filtro de segurança: só para quem eu escolher',
        html: `
<p>Outro pedido: a impressora colorida <code>\\\\FS01\\HP-Diretoria</code> deve aparecer <b>só</b> para a Diretoria. Mas a Diretoria está em Usuarios, junto com todo mundo.</p>
<p>Todo GPO tem, na aba ${B('Scope')}, a seção <b>Security Filtering</b>. Por padrão ela contém <b>Authenticated Users</b> (todo mundo logado). A GPO só se aplica a quem está nessa lista.</p>
<ol>
<li>${B('Add...')} o grupo <code>GG_Diretoria</code>.</li>
<li>${B('Remove')} o <i>Authenticated Users</i>.</li>
</ol>
<p>Pronto: a GPO continua vinculada em Usuarios, mas só se aplica a quem está no GG_Diretoria.</p>
<h3>🔧 Detalhe técnico (cai em entrevista)</h3>
<p>Desde uma atualização de segurança de 2016 (MS16-072), os computadores leem as GPOs <b>com a conta da máquina</b>. Se você simplesmente remove o Authenticated Users, nem a máquina consegue ler a GPO, e ela deixa de funcionar. O certo é tirar o <b>Apply</b> e manter o <b>Read</b>: o GPMC avisa disso, e no PowerShell isso é o <code>-PermissionLevel GpoRead -Replace</code>.</p>
<p>💡 Filtro de segurança × item-level targeting: o filtro vale para a GPO <b>inteira</b>; o targeting vale para <b>um item</b> (um mapeamento, uma impressora).</p>`,
        check: { q: 'Para uma GPO valer só para a Diretoria, o que muda no Security Filtering?', options: ['Adiciona GG_Diretoria e tira o Apply de Authenticated Users', 'Adiciona Domain Users', 'Apaga o link', 'Marca Enforced'], answer: 0, explain: 'A lista do filtro é quem recebe a GPO.' },
      },
    ],
    quiz: [
      { q: 'Enforced é marcado em…', options: ['Na OU', 'No link da GPO', 'No usuário', 'No grupo'], answer: 1, explain: 'É uma propriedade do vínculo.' },
      { q: 'Por padrão, o Security Filtering de uma GPO contém…', options: ['Domain Admins', 'Authenticated Users', 'Ninguém', 'Everyone'], answer: 1, explain: 'Por isso, por padrão, vale para todos na OU.' },
      { q: 'Qual combinação devolve a P: para a TI depois do Block Inheritance?', options: ['Apagar a GPO', 'Marcar Enforced no link da GPO que mapeia a P:', 'Desbloquear a conta', 'Mover a TI para Users'], answer: 1, explain: 'Enforced atravessa o bloqueio.' },
    ],
    mission: {
      goal: 'Libere o CMD e o Painel para a TI sem tirar a P: deles, e crie a GPO "Impressora Diretoria" que só a Diretoria recebe.',
      steps: [
        `No GPMC, botão direito na OU <b>TI</b> (em Usuarios) › ${B('Block Inheritance')}.`,
        `Em <b>Usuarios</b>, botão direito no link <b>Mapear unidades</b> › ${B('Enforced')}.`,
        `Botão direito em <b>Usuarios</b> › crie e vincule <code>Impressora Diretoria</code> › ${B('Edit...')} › ${M('User Configuration › Preferences › Control Panel Settings › Printers')} › ${B('New › Shared Printer')}: <code>\\\\FS01\\HP-Diretoria</code>.`,
        `Clique no link <b>Impressora Diretoria</b> › aba ${B('Scope')} › Security Filtering: ${B('Add...')} <code>GG_Diretoria</code> e ${B('Remove')} o <i>Authenticated Users</i>.`,
        'Confira na Estação de trabalho: Bruno (TI) com CMD e P:, Roberto com a impressora, Maria sem.',
      ],
      cli: '<code>Set-GPInheritance -Target "OU=TI,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local" -IsBlocked Yes</code> · <code>Set-GPLink -Name "Mapear unidades" -Target "OU=Usuarios,…" -Enforced Yes</code>',
      tasks: [
        { text: 'Bruno (TI) sem as restrições de Painel e CMD', check: (d) => { const s = rs(d, 'bruno.costa'); return !s.noCmd && !s.noControlPanel; } },
        { text: 'Bruno continua recebendo a unidade P:', check: (d) => !!drive(d, 'bruno.costa', 'P') },
        { text: 'Maria continua com Painel e CMD bloqueados', check: (d) => rs(d, 'maria.lima').noCmd === true && rs(d, 'maria.lima').noControlPanel === true },
        { text: 'Roberto (Diretoria) recebe a impressora \\\\FS01\\HP-Diretoria', check: (d) => printer(d, 'roberto.alves', '\\\\FS01\\HP-Diretoria') },
        { text: 'Por filtro de segurança: a impressora não chega para a Maria', check: (d) => { const g = gpoNamed(d, 'Impressora Diretoria'); return !!g && !g.filter.includes(WELL_KNOWN.AUTH.guid) && g.filter.includes(group(d, 'GG_Diretoria')?.guid) && !printer(d, 'maria.lima', '\\\\FS01\\HP-Diretoria'); } },
      ],
      hints: [
        'Block Inheritance fica no botão direito da OU TI, dentro do Group Policy Management (não no ADUC).',
        'Enforced fica no botão direito do LINK (o atalho da GPO embaixo da OU Usuarios), não na GPO em Group Policy Objects.',
        'Security Filtering está na aba Scope, que aparece quando você clica no link ou na GPO.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'gpo-senha', module: G, emoji: '🔑', title: 'Política de senhas do domínio', minutes: 15,
    pages: [
      {
        title: 'Onde mora a política de senhas',
        html: `
<p>As regras de senha (tamanho, complexidade, validade) e de bloqueio ficam em ${M('Computer Configuration › Policies › Windows Settings › Security Settings › Account Policies')}.</p>
<p>E aqui vem uma das pegadinhas mais famosas do AD:</p>
<div class="lab-map">⚠️ Para as <b>contas do domínio</b>, só vale a política de senhas de uma GPO vinculada <b>no domínio</b> (normalmente a <b>Default Domain Policy</b>). Vincular uma GPO com política de senha numa OU <b>não muda nada</b> para os usuários dessa OU.</div>
<p>Foi exatamente o que o Bruno fez: criou a GPO <b>"Senha Forte - TI"</b> (mínimo de 14 caracteres) e vinculou na OU TI, achando que a equipe de TI passaria a ter senhas mais fortes. Não passou. Ela só confunde quem lê o GPMC.</p>
<p>Se você realmente precisa de uma regra diferente para um grupo (ex.: admins com 16+ caracteres), o recurso certo é a <b>Fine-Grained Password Policy</b> (PSO), criada no Active Directory Administrative Center, não uma GPO.</p>`,
        check: { q: 'Uma GPO com "mínimo de 14 caracteres" vinculada na OU TI faz o quê com as senhas da TI?', options: ['Passa a exigir 14', 'Nada: para contas do domínio só vale a política vinculada no domínio', 'Bloqueia a TI', 'Exige 14 só no próximo mês'], answer: 1, explain: 'Política de senha do domínio vem da GPO do nível do domínio.' },
      },
      {
        title: 'O que é uma boa política hoje',
        html: `
<table class="t">
<tr><th>Configuração</th><th>Hoje na Café Brasil</th><th>Recomendação</th></tr>
<tr><td>Minimum password length</td><td>7</td><td><b>10 a 14</b> (tamanho é o que mais pesa)</td></tr>
<tr><td>Password must meet complexity</td><td>Enabled</td><td>Enabled</td></tr>
<tr><td>Maximum password age</td><td>42 dias</td><td>90 dias é o comum em empresas*</td></tr>
<tr><td>Enforce password history</td><td>24</td><td>24 (não deixa repetir as últimas)</td></tr>
<tr><td>Account lockout threshold</td><td>5</td><td>5 a 10</td></tr>
<tr><td>Account lockout duration</td><td>30 min</td><td>15 a 30 min</td></tr>
</table>
<p>* Debate atual: o NIST (órgão de padrões dos EUA) recomenda <b>não forçar troca periódica</b> e só trocar quando há suspeita de vazamento, porque trocas frequentes levam a senhas previsíveis ("Cafe@2026" → "Cafe@2027"). Muitas normas e auditorias ainda pedem 90 dias. No curso, vamos de 90.</p>
<h3>🧠 Senha longa &gt; senha "complicada"</h3>
<p><code>Cafe@26</code> tem símbolo, número e maiúscula, e cai em minutos. <code>cafe-com-pao-de-queijo-as-9</code> é muito mais forte e mais fácil de lembrar. Incentive <b>frases-senha</b>.</p>
<p>No laboratório, depois de mudar a política, tente criar um usuário com senha curta: o AD vai recusar com a mensagem de complexidade.</p>`,
        check: { q: 'O que mais aumenta a força de uma senha?', options: ['Trocar toda semana', 'O tamanho', 'Usar o nome da empresa', 'Escrever num papel'], answer: 1, explain: 'Cada caractere a mais multiplica as combinações.' },
      },
    ],
    quiz: [
      { q: 'Onde configurar a política de senhas para as contas do domínio?', options: ['Numa GPO vinculada na OU do setor', 'Na Default Domain Policy (vinculada no domínio)', 'No ADUC, em cada usuário', 'No DNS'], answer: 1, explain: 'Account Policies só valem para o domínio quando vêm do nível do domínio.' },
      { q: 'Para exigir senha mais forte só dos administradores, o recurso certo é…', options: ['GPO na OU dos admins', 'Fine-Grained Password Policy (PSO)', 'Item-level targeting', 'Enforced'], answer: 1, explain: 'PSO aplica política de senha diferente para grupos específicos.' },
      { q: 'Password history = 24 significa…', options: ['A senha dura 24 dias', 'Não pode repetir nenhuma das últimas 24 senhas', '24 tentativas antes de bloquear', '24 caracteres'], answer: 1, explain: 'Impede ficar alternando entre duas senhas.' },
    ],
    mission: {
      goal: 'Fortaleça a política de senhas do domínio (mínimo 10, complexidade, validade 90 dias, bloqueio entre 3 e 10) e acabe com a GPO enganosa do Bruno.',
      steps: [
        `No GPMC, em <b>cafebrasil.local</b>, botão direito em <b>Default Domain Policy</b> › ${B('Edit...')}.`,
        `${M('Computer Configuration › Policies › Windows Settings › Security Settings › Account Policies › Password Policy')}: <b>Minimum password length</b> = <code>10</code>, <b>Maximum password age</b> = <code>90</code>, complexidade Enabled.`,
        `Em <b>Account Lockout Policy</b>, confira o threshold (5) e a duração (30).`,
        `Em ${B('Group Policy Objects')}, botão direito em <b>Senha Forte - TI</b> › ${B('Delete')}.`,
        'Responda: qual o tamanho mínimo de senha que vale para o Bruno (TI) agora?',
      ],
      cli: '<code>Set-ADDefaultDomainPasswordPolicy -Identity cafebrasil.local -MinPasswordLength 10 -MaxPasswordAge 90.00:00:00</code>',
      tasks: [
        { text: 'Mínimo de 10+ caracteres e complexidade ligada', check: (d) => d.pwPolicy().minLength >= 10 && d.pwPolicy().complexity },
        { text: 'Validade máxima da senha entre 1 e 90 dias', check: (d) => d.pwPolicy().maxAgeDays >= 1 && d.pwPolicy().maxAgeDays <= 90 },
        { text: 'Bloqueio de conta entre 3 e 10 tentativas', check: (d) => d.pwPolicy().lockoutThreshold >= 3 && d.pwPolicy().lockoutThreshold <= 10 },
        { text: 'GPO "Senha Forte - TI" apagada (ou sem vínculo)', check: (d) => { const g = gpoNamed(d, 'Senha Forte - TI'); return !g || !d.links.some((l) => l.gpo === g.guid); } },
        { text: 'Responder o mínimo que vale para o Bruno', key: 'bruno-min', input: { placeholder: 'número de caracteres' }, check: (d, ctx) => Number(ctx.answers?.['bruno-min']) === d.pwPolicy().minLength, simulate: (ctx) => { ctx.answers['bruno-min'] = '10'; } },
      ],
      hints: [
        'Edite a Default Domain Policy (vinculada no domínio), não crie outra GPO.',
        'Account Policies ficam em Computer Configuration › Policies › Windows Settings › Security Settings.',
        'O mínimo do Bruno é o mesmo de todo o domínio: o que você colocou na Default Domain Policy.',
      ],
    },
  },
];
