// Módulos 4 (DNS), 5 (PowerShell), 6 (Dia a dia e segurança) e 7 (Projeto final).
import { M, B, K, OU, user, group, comp, ou, inOU, isMember, ran, logged, can, rs, norm, answer } from './kit.js';
import { analyze } from '../core/health.js';
import { DAYMS } from '../core/directory.js';
import { LAB_PASSWORD } from '../core/lab.js';

const resolvesTo = (d, name, ip) => { const r = d.resolve(name); return r.ok && r.ips.includes(ip); };
const rec = (d, name, type) => (d.dns['cafebrasil.local'] ?? []).find((r) => r.name === name && r.type === type);
const usersIn = (d, path) => { const o = ou(d, path); return o ? d.all('user').filter((u) => u.parent === o.guid) : []; };
const inactiveCount = (d) => d.all().filter((o) => (o.type === 'user' || o.type === 'computer') && o.attrs.sam !== 'krbtgt' && (o.attrs.lastLogon ?? o.created) < d.clock - 90 * DAYMS).length;
const CSV = [['livia.carvalho', 'Vendedora'], ['otavio.ramos', 'Vendedor'], ['beatriz.teixeira', 'Atendente'], ['caio.moreira', 'Estoquista']];

export const MODULE4 = [
  // =====================================================================
  {
    id: 'dns', module: 'DNS do Active Directory', emoji: '📖', title: 'DNS: a lista telefônica do domínio', minutes: 18,
    pages: [
      {
        title: 'Sem DNS, não existe AD',
        html: `
<p>Computadores conversam por <b>endereço IP</b> (192.168.10.6). Pessoas preferem <b>nomes</b> (fs01). O <b>DNS</b> é a lista telefônica que traduz um no outro.</p>
<p>No Active Directory, o DNS não é um acessório: é <b>obrigatório</b>. Quando o PC-ANA liga, a primeira coisa que ele faz é perguntar ao DNS: <i>"onde tem um controlador de domínio do cafebrasil.local?"</i>. A resposta vem de registros especiais do tipo <b>SRV</b>, que o próprio AD cria:</p>
<pre class="tree">_ldap._tcp.cafebrasil.local      SRV  → dc01.cafebrasil.local:389
_kerberos._tcp.cafebrasil.local  SRV  → dc01.cafebrasil.local:88</pre>
<h3>💥 O erro clássico</h3>
<p>Um técnico configura o PC com DNS <code>8.8.8.8</code> (Google) "porque a internet fica mais rápida". O Google não sabe nada de <code>cafebrasil.local</code>. Resultado: o PC não acha o DC, o logon de domínio falha, as GPOs não aplicam, as pastas não abrem.</p>
<div class="lab-map">✅ Regra: <b>todo computador do domínio usa o DC como DNS</b> (aqui, 192.168.10.5). O DC é que pergunta à internet quando o nome é de fora (isso se chama <i>forwarder</i>).</div>
<p>A zona <code>cafebrasil.local</code> é <b>integrada ao AD</b>: os registros ficam guardados dentro do próprio AD e são replicados para todos os DCs automaticamente.</p>`,
        check: { q: 'O PC-ANA está com DNS 8.8.8.8. O que acontece no logon de domínio?', options: ['Funciona normal', 'Falha: o Google não conhece os registros do cafebrasil.local', 'Fica mais rápido', 'Só falha o e-mail'], answer: 1, explain: 'Sem achar os registros SRV, o PC não encontra o DC.' },
      },
      {
        title: 'Registros A e CNAME',
        html: `
<table class="t">
<tr><th>Tipo</th><th>O que faz</th><th>Exemplo</th></tr>
<tr><td><b>A</b> (Host)</td><td>nome → IP</td><td><code>fs01</code> → 192.168.10.6</td></tr>
<tr><td><b>CNAME</b> (Alias)</td><td>nome → <b>outro nome</b> (um apelido)</td><td><code>arquivos</code> → fs01.cafebrasil.local</td></tr>
<tr><td>SRV</td><td>"quem presta tal serviço"</td><td>_ldap._tcp → dc01</td></tr>
<tr><td>PTR</td><td>IP → nome (zona reversa)</td><td>192.168.10.6 → fs01</td></tr>
</table>
<h3>🤔 Por que usar apelido (CNAME)?</h3>
<p>Os funcionários acessam o sistema de gestão pelo endereço <code>sistema</code>. Se você criar <code>sistema</code> como CNAME para <code>erp</code>, e um dia o ERP mudar de servidor, você troca <b>um</b> registro (o A do erp) e todos os apelidos acompanham. Ninguém precisa mudar atalho nenhum.</p>
<p>Regra: um nome que é CNAME <b>não pode</b> ter outro registro com o mesmo nome. E o CNAME aponta para um <b>nome</b>, nunca para um IP.</p>
<h3>📍 Onde criar</h3>
<p>No ${B('📖 DNS')}: ${M('DC01 › Forward Lookup Zones › cafebrasil.local')}, botão direito › ${B('New Host (A or AAAA)...')} ou ${B('New Alias (CNAME)...')}. Para corrigir um IP errado: clique duplo no registro e edite.</p>`,
        check: { q: 'O CNAME "sistema" aponta para…', options: ['Um IP', 'Outro nome (ex.: erp.cafebrasil.local)', 'Um usuário', 'Uma OU'], answer: 1, explain: 'CNAME é apelido: nome para nome.' },
      },
      {
        title: 'Testando: nslookup, Resolve-DnsName e ping',
        html: `
<p>Três ferramentas para provar que o nome resolve:</p>
<pre class="cli-sample">PS&gt; nslookup sistema
Server:  dc01.cafebrasil.local
Address:  192.168.10.5

Name:    erp.cafebrasil.local
Address:  192.168.20.10
Aliases:  sistema.cafebrasil.local</pre>
<ul>
<li><code>nslookup nome</code>: o clássico; mostra qual DNS respondeu e a cadeia de apelidos.</li>
<li><code>Resolve-DnsName nome</code>: a versão PowerShell (retorna objetos).</li>
<li><code>ping nome</code>: resolve e testa se a máquina responde.</li>
</ul>
<p>Na ${B('💻 Estação de trabalho')}, depois do logon, também há um campo para testar nomes "de dentro do PC".</p>
<h3>🎫 Chamados de hoje</h3>
<ol>
<li>O ERP da filial (192.168.20.10) precisa do nome <code>erp</code>, com o apelido <code>sistema</code>.</li>
<li>Querem acessar os arquivos por <code>\\\\arquivos</code> em vez de <code>\\\\fs01</code>.</li>
<li>A impressora do Financeiro trocou de IP: agora é <b>192.168.10.61</b>, mas o DNS ainda aponta <code>impressora-fin</code> para o IP antigo.</li>
</ol>`,
        check: { q: 'Qual comando PowerShell resolve um nome no DNS?', options: ['Get-ADUser', 'Resolve-DnsName', 'Test-Path', 'Get-DnsName'], answer: 1, explain: 'Resolve-DnsName nome.' },
      },
    ],
    quiz: [
      { q: 'Por que todo PC do domínio deve usar o DC como DNS?', options: ['É mais rápido', 'Só o DNS do AD conhece os registros (SRV) que localizam os DCs', 'Por licença', 'Não precisa'], answer: 1, explain: 'Sem isso o PC não acha o controlador de domínio.' },
      { q: 'Registro A faz…', options: ['nome → IP', 'nome → nome', 'IP → nome', 'serviço → servidor'], answer: 0, explain: 'A = Address.' },
      { q: 'Vantagem do CNAME "sistema" → "erp":', options: ['Nenhuma', 'Se o ERP mudar de IP, só o registro A do erp muda', 'Deixa a rede mais rápida', 'Criptografa'], answer: 1, explain: 'O apelido acompanha o nome verdadeiro.' },
    ],
    mission: {
      goal: 'Atenda os três chamados de DNS: erp + apelido sistema, apelido arquivos para o FS01 e o IP novo da impressora do Financeiro.',
      steps: [
        `Abra ${B('📖 DNS')} › ${M('DC01 › Forward Lookup Zones › cafebrasil.local')}.`,
        `Botão direito › ${B('New Host (A or AAAA)...')}: Name <code>erp</code>, IP <code>192.168.20.10</code> › ${B('Add Host')}.`,
        `Botão direito › ${B('New Alias (CNAME)...')}: Alias <code>sistema</code>, FQDN do alvo <code>erp.cafebrasil.local</code>. Depois outro: <code>arquivos</code> → <code>fs01.cafebrasil.local</code>.`,
        `Clique duplo em <b>impressora-fin</b> e troque o IP para <code>192.168.10.61</code>.`,
        `Teste no PowerShell: <code>nslookup sistema</code>.`,
      ],
      cli: '<code>Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name erp -IPv4Address 192.168.20.10</code> · <code>Add-DnsServerResourceRecordCName -ZoneName cafebrasil.local -Name sistema -HostNameAlias erp.cafebrasil.local</code>',
      tasks: [
        { text: 'erp.cafebrasil.local resolve para 192.168.20.10', check: (d) => resolvesTo(d, 'erp', '192.168.20.10') && !!rec(d, 'erp', 'A') },
        { text: 'sistema é um apelido (CNAME) que chega no ERP', check: (d) => !!rec(d, 'sistema', 'CNAME') && resolvesTo(d, 'sistema', '192.168.20.10') },
        { text: 'arquivos é um apelido (CNAME) do FS01', check: (d) => !!rec(d, 'arquivos', 'CNAME') && resolvesTo(d, 'arquivos', '192.168.10.6') },
        { text: 'impressora-fin aponta só para o IP novo (192.168.10.61)', check: (d) => { const r = d.resolve('impressora-fin'); return r.ok && r.ips.length === 1 && r.ips[0] === '192.168.10.61'; } },
        { text: 'Testar com nslookup, Resolve-DnsName ou ping', check: (d, ctx) => ctx.resolves.length > 0 },
      ],
      hints: [
        'No CNAME, o alvo é um NOME (erp.cafebrasil.local), não um IP.',
        'Se criou um A novo para impressora-fin sem apagar o antigo, o nome fica com dois IPs. Apague ou edite o antigo.',
        'No PowerShell: nslookup sistema (ou ping sistema).',
      ],
    },
  },
];

export const MODULE5 = [
  // =====================================================================
  {
    id: 'ps-basico', module: 'PowerShell para AD', emoji: '⚡', title: 'PowerShell: consultar e alterar em massa', minutes: 25,
    pages: [
      {
        title: 'Por que aprender PowerShell',
        html: `
<p>Clicar é ótimo para uma coisa. Para <b>cinquenta</b>, é tortura. Pedido do Marketing: <i>"o departamento de todo mundo do Marketing está errado no Teams"</i>. No ADUC são três cliques por pessoa. No PowerShell é <b>uma linha</b>.</p>
<h3>📐 A gramática: Verbo-Substantivo</h3>
<table class="t">
<tr><th>Verbo</th><th>Faz</th><th>Exemplos</th></tr>
<tr><td><code>Get-</code></td><td>consulta (nunca altera nada: pode usar sem medo)</td><td>Get-ADUser, Get-ADGroup, Get-GPO</td></tr>
<tr><td><code>New-</code></td><td>cria</td><td>New-ADUser, New-ADGroup</td></tr>
<tr><td><code>Set-</code></td><td>altera</td><td>Set-ADUser, Set-ADAccountPassword</td></tr>
<tr><td><code>Remove-</code></td><td>apaga ⚠️</td><td>Remove-ADUser</td></tr>
<tr><td><code>Add-</code> / <code>Enable-</code> / <code>Disable-</code> / <code>Move-</code>…</td><td>ações específicas</td><td>Add-ADGroupMember, Disable-ADAccount</td></tr>
</table>
<p>Parâmetros começam com hífen: <code>Get-ADUser -Identity ana.souza -Properties Department</code>.</p>
<h3>🧭 Três atalhos que salvam vidas</h3>
<ul>
<li>${K('Tab')}: completa nomes de comandos, parâmetros e até logins. Digite <code>Get-ADU</code> + Tab.</li>
<li><code>Get-Help Get-ADUser</code>: mostra a sintaxe e um exemplo.</li>
<li>${K('↑')}: traz o comando anterior para você corrigir em vez de redigitar.</li>
</ul>
<h3>⚠️ A pegadinha do -Properties</h3>
<p>O <code>Get-ADUser</code> traz só umas 10 propriedades básicas (nome, logon, habilitado…). <b>Department, Title, LastLogonDate</b> e outras só vêm se você pedir: <code>-Properties Department</code> (ou <code>-Properties *</code> para tudo). Se você filtrar por uma propriedade que não veio, o resultado fica vazio e você não entende por quê. O laboratório avisa quando isso acontece.</p>`,
        check: { q: 'Qual verbo você pode usar sem medo de estragar algo?', options: ['Remove-', 'Set-', 'Get-', 'New-'], answer: 2, explain: 'Get- só lê.' },
      },
      {
        title: 'O pipeline: a esteira de objetos',
        html: `
<p>A barra vertical <code>|</code> (pipe) liga comandos numa esteira: a <b>saída</b> de um vira a <b>entrada</b> do próximo. E o que passa na esteira não é texto, são <b>objetos</b> (usuários de verdade, com todas as propriedades).</p>
<pre class="cli-sample">Get-ADUser -Filter * -SearchBase "OU=Marketing,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local" |
    Set-ADUser -Department Marketing</pre>
<p>Lendo em voz alta: <i>"pegue todos os usuários da OU Marketing e, para cada um, defina o departamento como Marketing"</i>.</p>
<h3>🔎 Filtrando: -Filter × Where-Object</h3>
<table class="t">
<tr><th></th><th><code>-Filter</code></th><th><code>| Where-Object</code></th></tr>
<tr><td>Quem filtra</td><td>o <b>DC</b> (servidor)</td><td>o seu PowerShell, depois de receber tudo</td></tr>
<tr><td>Exemplo</td><td><code>Get-ADUser -Filter "Department -eq 'Comercial'"</code></td><td><code>Get-ADUser -Filter * -Properties Department | Where-Object { $_.Department -eq 'Comercial' }</code></td></tr>
<tr><td>Quando usar</td><td>sempre que der (mais rápido)</td><td>filtros que o -Filter não faz</td></tr>
</table>
<p>Operadores: <code>-eq</code> (igual), <code>-ne</code> (diferente), <code>-like</code> (com curinga <code>*</code>: <code>"Name -like 'Ana*'"</code>), <code>-gt</code>/<code>-lt</code> (maior/menor), unidos com <code>-and</code> / <code>-or</code>.</p>
<h3>🧰 Moldando a saída</h3>
<ul>
<li><code>| Select-Object Name,Department</code>: escolhe colunas</li>
<li><code>| Sort-Object Name</code>: ordena</li>
<li><code>| Measure-Object</code>: conta (Count)</li>
<li><code>| Format-Table</code> (ou <code>ft</code>): mostra em tabela</li>
</ul>`,
        check: { q: 'Em Get-ADUser -Filter * | Measure-Object, o que o Measure-Object recebe?', options: ['Texto', 'Os objetos de usuário', 'Nada', 'Um arquivo'], answer: 1, explain: 'O pipeline passa objetos; o Measure conta quantos chegaram.' },
      },
      {
        title: 'Consultas que todo admin usa',
        html: `
<table class="t">
<tr><th>Pergunta</th><th>Comando</th></tr>
<tr><td>Quem está bloqueado?</td><td><code>Search-ADAccount -LockedOut</code></td></tr>
<tr><td>Quem está desabilitado?</td><td><code>Search-ADAccount -AccountDisabled -UsersOnly</code></td></tr>
<tr><td>Contas paradas há 90+ dias</td><td><code>Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00</code></td></tr>
<tr><td>Senhas que nunca expiram</td><td><code>Search-ADAccount -PasswordNeverExpires</code></td></tr>
<tr><td>Quem está no grupo (atravessando aninhamento)</td><td><code>Get-ADGroupMember DL_Financeiro_M -Recursive</code></td></tr>
<tr><td>De quais grupos a Ana é membro</td><td><code>Get-ADPrincipalGroupMembership ana.souza</code></td></tr>
<tr><td>Quantos usuários habilitados no Comercial</td><td><code>Get-ADUser -Filter "Enabled -eq $true" -SearchBase "OU=Comercial,…" | Measure-Object</code></td></tr>
</table>
<p>💡 <code>90.00:00:00</code> é um <b>TimeSpan</b>: dias.horas:minutos:segundos. Então 90 dias.</p>
<p>💡 O <code>-SearchBase</code> recebe o <b>DN</b> da OU, sempre entre aspas (por causa das vírgulas).</p>`,
        check: { q: 'O que significa 90.00:00:00 no -TimeSpan?', options: ['90 minutos', '90 horas', '90 dias', '90 segundos'], answer: 2, explain: 'Formato dias.horas:minutos:segundos.' },
      },
    ],
    quiz: [
      { q: 'Por que Where-Object { $_.Department -eq "X" } volta vazio depois de Get-ADUser -Filter *?', options: ['Bug', 'Department não veio: faltou -Properties Department', 'O Marketing não existe', 'Precisa de aspas simples'], answer: 1, explain: 'Propriedades estendidas só vêm quando pedidas.' },
      { q: '-Filter é processado onde?', options: ['No seu PowerShell', 'No controlador de domínio', 'No FS01', 'No DNS'], answer: 1, explain: 'Por isso é mais rápido que Where-Object.' },
      { q: 'Qual comando conta objetos no pipeline?', options: ['Count-Object', 'Measure-Object', 'Sum-Object', 'Get-Count'], answer: 1, explain: 'Measure-Object mostra o Count.' },
    ],
    mission: {
      goal: 'Arrume o departamento do Marketing com uma linha só e responda duas perguntas consultando o AD pelo PowerShell.',
      steps: [
        `Abra o ${B('>_ PowerShell')}. Veja o problema: <code>Get-ADUser -Filter * -SearchBase "${OU('Marketing', 'Usuarios', 'CafeBrasil')}" -Properties Department | ft Name,Department</code>`,
        `Corrija todos de uma vez: o mesmo Get-ADUser (sem o ft) <code>| Set-ADUser -Department Marketing</code>.`,
        'Conte os usuários habilitados da OU Comercial com <code>-Filter "Enabled -eq $true"</code>, <code>-SearchBase</code> e <code>| Measure-Object</code>.',
        'Conte as contas (usuários e computadores) paradas há mais de 90 dias com <code>Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00</code>.',
      ],
      cli: 'Use ↑ para reaproveitar o comando anterior e Tab para completar nomes.',
      tasks: [
        { text: 'Todos os usuários da OU Marketing com Department = Marketing', check: (d) => { const us = usersIn(d, 'CafeBrasil/Usuarios/Marketing'); return us.length >= 3 && us.every((u) => u.attrs.department === 'Marketing'); } },
        { text: 'Usar Get-ADUser com -Filter', check: (d, ctx) => ran(ctx, /get-aduser\b.*-filter/i) },
        answer('comercial-on', 'Quantos usuários habilitados há na OU Comercial?', 'número', (a, d) => Number(a) === usersIn(d, 'CafeBrasil/Usuarios/Comercial').filter((u) => u.attrs.enabled).length, '2'),
        { text: 'Usar Search-ADAccount', check: (d, ctx) => ran(ctx, /search-adaccount/i) },
        answer('inativos', 'Quantas contas o Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 encontrou?', 'número', (a, d) => Number(a) === inactiveCount(d), '3'),
      ],
      hints: [
        'O DN do Marketing é OU=Marketing,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local (entre aspas).',
        'Primeiro rode só o Get-ADUser para ver quem vem; depois acrescente | Set-ADUser -Department Marketing.',
        'O Measure-Object mostra Count. Para os inativos, conte as linhas que o Search-ADAccount mostrou.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'ps-lote', module: 'PowerShell para AD', emoji: '📦', title: 'Criar usuários em lote a partir de um CSV', minutes: 25,
    pages: [
      {
        title: 'Variáveis, $_ e ForEach-Object',
        html: `
<p>O RH mandou a planilha com os 4 novos funcionários da Filial Rio. Criar à mão é possível, mas imagine se fossem 400. Vamos aprender o padrão que todo admin usa.</p>
<h3>📦 Variáveis: caixinhas com nome</h3>
<pre class="cli-sample">$senha = ConvertTo-SecureString "Bem-vindo@2026" -AsPlainText -Force</pre>
<p>Agora <code>$senha</code> guarda a senha no formato que o AD exige (SecureString). Use quantas vezes quiser: <code>-AccountPassword $senha</code>.</p>
<h3>🔁 ForEach-Object e o $_</h3>
<p><code>ForEach-Object { … }</code> roda o bloco entre chaves <b>uma vez para cada objeto</b> que chega pelo pipeline. Dentro do bloco, <code>$_</code> é "o item da vez".</p>
<pre class="cli-sample">$novos | ForEach-Object { New-ADUser -Name $_.Login … }</pre>
<h3>⚠️ A pegadinha das aspas</h3>
<p>Para juntar texto com propriedades dentro de aspas, use <code>$( )</code>:</p>
<table class="t">
<tr><th>Escrito</th><th>Vira</th></tr>
<tr><td><code>"$_.Nome $_.Sobrenome"</code></td><td>❌ <code>@{Nome=Livia; …}.Nome …</code> (o PowerShell só expande o <code>$_</code>)</td></tr>
<tr><td><code>"$($_.Nome) $($_.Sobrenome)"</code></td><td>✅ <code>Livia Carvalho</code></td></tr>
</table>
<p>Fora de aspas, <code>$_.Login</code> funciona normalmente.</p>`,
        check: { q: 'Dentro do ForEach-Object, o que é $_?', options: ['A última variável criada', 'O objeto da vez que veio pelo pipeline', 'O usuário logado', 'Um erro'], answer: 1, explain: 'A cada volta, $_ é um item diferente.' },
      },
      {
        title: 'Import-Csv: da planilha para o AD',
        html: `
<p>O arquivo do RH está em <code>C:\\RH\\novos-filial.csv</code> (veja com <code>Get-Content C:\\RH\\novos-filial.csv</code>):</p>
<pre class="cli-sample">Nome;Sobrenome;Login;Cargo;Departamento
Livia;Carvalho;livia.carvalho;Vendedora;Filial Rio
…</pre>
<p>Repare no separador: <b>ponto e vírgula</b>. É o padrão do Excel em português (porque a vírgula é o separador decimal). O <code>Import-Csv</code> espera vírgula, então informe: <code>-Delimiter ";"</code>.</p>
<p><code>Import-Csv</code> transforma cada linha num objeto com as colunas como propriedades: <code>$_.Nome</code>, <code>$_.Login</code>, <code>$_.Cargo</code>…</p>
<h3>🧪 O jeito seguro de fazer em lote</h3>
<ol>
<li><b>Olhe antes</b>: <code>Import-Csv C:\\RH\\novos-filial.csv -Delimiter ";" | Format-Table</code>. As colunas apareceram certinhas?</li>
<li><b>Guarde numa variável</b>: <code>$novos = Import-Csv … -Delimiter ";"</code></li>
<li><b>Crie</b>: <code>$novos | ForEach-Object { New-ADUser -Name "$($_.Nome) $($_.Sobrenome)" -SamAccountName $_.Login -GivenName $_.Nome -Surname $_.Sobrenome -Title $_.Cargo -Department $_.Departamento -Path "OU=Filial Rio,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local" -AccountPassword $senha -Enabled $true -ChangePasswordAtLogon $true }</code></li>
<li><b>Grupos</b>: <code>$novos | ForEach-Object { Add-ADGroupMember GG_FilialRio -Members $_.Login }</code></li>
<li><b>Confira</b>: <code>Get-ADGroupMember GG_FilialRio</code></li>
</ol>
<p>💡 Comando grande? Escreva no bloco de notas, confira com calma e cole no PowerShell (o console do laboratório aceita colar).</p>`,
        check: { q: 'Por que usar -Delimiter ";" neste CSV?', options: ['Por estética', 'Porque o arquivo separa as colunas com ponto e vírgula', 'Para criptografar', 'Porque o AD exige'], answer: 1, explain: 'Sem isso, cada linha vira uma coluna só.' },
      },
    ],
    quiz: [
      { q: 'Como juntar Nome e Sobrenome dentro de aspas?', options: ['"$_.Nome $_.Sobrenome"', '"$($_.Nome) $($_.Sobrenome)"', "'$_.Nome $_.Sobrenome'", '$_.Nome + $_.Sobrenome'], answer: 1, explain: 'Propriedade dentro de aspas precisa de $( ).' },
      { q: 'O que o Import-Csv devolve?', options: ['Um texto único', 'Um objeto por linha, com as colunas como propriedades', 'Usuários do AD', 'Nada'], answer: 1, explain: 'Por isso dá para usar $_.Login.' },
      { q: 'Antes de rodar um comando que cria 400 contas, o que fazer?', options: ['Rodar direto', 'Conferir os dados (ft) e testar com poucas linhas', 'Reiniciar o DC', 'Desligar o DNS'], answer: 1, explain: 'Erro em lote é erro multiplicado.' },
    ],
    mission: {
      goal: 'Crie os 4 funcionários da planilha do RH na OU Filial Rio, habilitados, com troca de senha no primeiro logon e no grupo GG_FilialRio, usando Import-Csv.',
      steps: [
        `No ${B('>_ PowerShell')}, veja os arquivos: <code>dir C:\\RH</code> e <code>Get-Content C:\\RH\\leia-me.txt</code>.`,
        'Confira a planilha: <code>Import-Csv C:\\RH\\novos-filial.csv -Delimiter ";" | ft</code>',
        'Crie a variável da senha inicial combinada com o RH: <code>$senha = ConvertTo-SecureString "Bem-vindo@2026" -AsPlainText -Force</code>',
        'Guarde a planilha em <code>$novos</code> e rode o <code>ForEach-Object</code> com <code>New-ADUser</code> (veja a página 2).',
        'Coloque todos no GG_FilialRio e confira com <code>Get-ADGroupMember GG_FilialRio</code>.',
      ],
      cli: 'Errou um usuário? Apague só ele (Remove-ADUser login) e rode de novo só para ele.',
      tasks: [
        { text: 'Os 4 usuários da planilha existem na OU Filial Rio, habilitados', check: (d) => CSV.every(([sam]) => { const u = user(d, sam); return inOU(d, u, 'CafeBrasil/Usuarios/Filial Rio') && u.attrs.enabled; }) },
        { text: 'Cargo e departamento vieram da planilha', check: (d) => CSV.every(([sam, title]) => { const u = user(d, sam); return u?.attrs.title === title && u.attrs.department === 'Filial Rio'; }) },
        { text: 'Todos com troca de senha obrigatória no primeiro logon', check: (d) => CSV.every(([sam]) => user(d, sam)?.attrs.mustChange) },
        { text: 'Todos membros do GG_FilialRio', check: (d) => CSV.every(([sam]) => isMember(d, group(d, 'GG_FilialRio'), user(d, sam))) },
        { text: 'Usar Import-Csv', check: (d, ctx) => ran(ctx, /import-csv/i) },
      ],
      hints: [
        'Esqueceu o -Delimiter ";"? Os nomes vêm vazios e o New-ADUser reclama de -Name vazio.',
        'Dentro de aspas use "$($_.Nome) $($_.Sobrenome)". Fora de aspas, $_.Login funciona direto.',
        'O caminho da OU vai entre aspas: -Path "OU=Filial Rio,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"',
      ],
    },
  },
];

export const MODULE6 = [
  // =====================================================================
  {
    id: 'onboarding', module: 'Dia a dia e segurança', emoji: '🔄', title: 'Admissão e desligamento', minutes: 18,
    pages: [
      {
        title: 'Admissão: copiar um usuário modelo',
        html: `
<p>Chegou a <b>Fernanda Gomes</b>, nova analista do Financeiro. Ela precisa ter exatamente os mesmos acessos da Ana. Em vez de lembrar grupo por grupo, use o <b>Copy</b> do ADUC: botão direito na Ana › ${B('Copy...')}.</p>
<p>O assistente pede nome, logon e senha da pessoa nova e <b>copia</b> da conta original:</p>
<ul>
<li>✅ a OU (a Fernanda nasce no Financeiro)</li>
<li>✅ os grupos (Member Of): GG_Financeiro e, por tabela, os acessos</li>
<li>✅ departamento, empresa, gerente e as opções de conta</li>
<li>❌ não copia nome, logon, e-mail, senha, telefone (são pessoais)</li>
</ul>
<h3>🧑‍💼 Contas modelo</h3>
<p>Copiar de uma pessoa real tem um risco: se a Ana ganhou um acesso especial só dela, a Fernanda herda sem ninguém perceber. Por isso muitas empresas mantêm <b>contas modelo</b> desabilitadas (ex.: <code>_modelo.financeiro</code>), só com os grupos padrão do setor, e sempre copiam delas.</p>
<p>No PowerShell, o equivalente é <code>New-ADUser … -Instance (Get-ADUser ana.souza -Properties Department,Title)</code> + <code>Add-ADGroupMember</code> (o -Instance copia atributos, mas não os grupos).</p>`,
        check: { q: 'O Copy... do ADUC copia os grupos da conta original?', options: ['Sim', 'Não', 'Só os Domain Local', 'Só se for admin'], answer: 0, explain: 'Copia o Member Of (por isso o cuidado com acessos especiais).' },
      },
      {
        title: 'Desligamento: o checklist',
        html: `
<p>O <b>Pedro Santos</b> (Comercial) foi desligado hoje. O desligamento mal feito é uma das maiores falhas de segurança das empresas: ex-funcionário com acesso, às vezes por meses.</p>
<h3>✅ O checklist</h3>
<ol>
<li><b>Desabilite</b> a conta imediatamente (não apague!). Apagar perde o SID: arquivos e caixas de e-mail dele viram "conta desconhecida", e não dá para voltar atrás.</li>
<li><b>Anote na descrição</b>: data e número do chamado (<code>Desligado em 04/12/2026 - chamado 4521</code>). Daqui a 6 meses, alguém vai querer saber.</li>
<li><b>Tire dos grupos</b> (fica só o Domain Users, que é o grupo primário). Se alguém reabilitar a conta por engano, ela volta sem acessos.</li>
<li><b>Mova</b> para uma OU <b>Desligados</b>, longe das GPOs e dos olhos de quem administra os setores.</li>
<li>Depois de 30 a 90 dias (política da empresa e do jurídico), <b>apague</b>.</li>
</ol>
<p>Fora do AD, o checklist continua: e-mail, VPN, sistemas que não usam o AD, crachá físico… mas isso já é outra história.</p>`,
        check: { q: 'Por que desabilitar em vez de apagar no dia do desligamento?', options: ['Para economizar espaço', 'Apagar é irreversível e perde o SID (arquivos e histórico)', 'Porque o AD não deixa apagar', 'Para ele continuar acessando'], answer: 1, explain: 'Desabilitar é reversível; apagar, não.' },
      },
    ],
    quiz: [
      { q: 'Primeiro passo no desligamento:', options: ['Apagar a conta', 'Desabilitar a conta', 'Trocar o nome', 'Nada'], answer: 1, explain: 'Corta o acesso na hora e é reversível.' },
      { q: 'Por que tirar o desligado dos grupos?', options: ['Para ele receber menos e-mail', 'Se a conta for reabilitada por engano, volta sem acessos', 'É obrigatório pelo Windows', 'Não precisa'], answer: 1, explain: 'Defesa em profundidade.' },
      { q: 'Vantagem de copiar de uma conta modelo em vez de uma pessoa:', options: ['Mais rápido', 'Não herda acessos especiais de alguém', 'Copia a senha', 'Não precisa de OU'], answer: 1, explain: 'O modelo tem só o padrão do setor.' },
    ],
    mission: {
      goal: 'Faça o desligamento do Pedro (Comercial) e a admissão da Fernanda Gomes no Financeiro, copiando da Ana.',
      steps: [
        `No ADUC, em <b>Comercial</b>, botão direito no <b>Pedro Santos</b> › ${B('Disable Account')}.`,
        `Clique duplo nele › ${B('General')} › Description: <code>Desligado em 04/12/2026 - chamado 4521</code>. Na aba ${B('Member Of')}, remova o GG_Comercial.`,
        `Crie a OU <code>Desligados</code> dentro de CafeBrasil e mova o Pedro para lá.`,
        `Em <b>Financeiro</b>, botão direito na <b>Ana Souza</b> › ${B('Copy...')}: Fernanda / Gomes, logon <code>fernanda.gomes</code>, senha <code>${LAB_PASSWORD}</code> com troca obrigatória.`,
      ],
      cli: '<code>Disable-ADAccount pedro.santos</code> · <code>Remove-ADGroupMember GG_Comercial -Members pedro.santos</code> · <code>Get-ADUser pedro.santos | Move-ADObject -TargetPath "OU=Desligados,OU=CafeBrasil,DC=cafebrasil,DC=local"</code>',
      tasks: [
        { text: 'Pedro desabilitado', check: (d) => user(d, 'pedro.santos')?.attrs.enabled === false },
        { text: 'Pedro com a data do desligamento na descrição', check: (d) => /deslig/i.test(user(d, 'pedro.santos')?.attrs.description ?? '') },
        { text: 'Pedro fora de todos os grupos (exceto Domain Users)', check: (d) => d.groupsOf(user(d, 'pedro.santos')).every((g) => g.name === 'Domain Users') },
        { text: 'Pedro na OU Desligados (dentro de CafeBrasil)', check: (d) => inOU(d, user(d, 'pedro.santos'), 'CafeBrasil/Desligados') },
        { text: 'Fernanda no Financeiro, habilitada, no GG_Financeiro e com troca de senha obrigatória', check: (d) => { const u = user(d, 'fernanda.gomes'); return inOU(d, u, 'CafeBrasil/Usuarios/Financeiro') && u.attrs.enabled && isMember(d, group(d, 'GG_Financeiro'), u) && u.attrs.mustChange && /^financeiro$/i.test(u.attrs.department); } },
      ],
      hints: [
        'A descrição fica na aba General das propriedades do Pedro.',
        'Copy… fica no botão direito da Ana. A conta nova nasce na mesma OU e com os mesmos grupos.',
        'Se a Fernanda ficou sem departamento, preencha na aba Organization: Financeiro.',
      ],
    },
  },

  // =====================================================================
  {
    id: 'seguranca', module: 'Dia a dia e segurança', emoji: '🛡️', title: 'Auditoria e saúde do AD', minutes: 25,
    pages: [
      {
        title: 'As portas que os atacantes procuram',
        html: `
<p>Quando um invasor entra na rede (geralmente por um e-mail de phishing), o alvo dele é um só: virar <b>Domain Admin</b>. Com isso ele controla todos os computadores, lê todos os arquivos e pode criptografar tudo (ransomware). As "portas" que ele procura são quase sempre as mesmas:</p>
<table class="t">
<tr><th>Falha</th><th>Por que é grave</th><th>Correção</th></tr>
<tr><td>Contas comuns no <b>Domain Admins</b></td><td>O PC do estagiário infectado = domínio inteiro comprometido</td><td>Só contas administrativas separadas (ex.: adm.bruno) e o mínimo de gente</td></tr>
<tr><td><b>Guest</b> habilitado</td><td>Conta sem senha</td><td>Desabilitar</td></tr>
<tr><td>Sem bloqueio por tentativas</td><td>Força bruta livre</td><td>Lockout 5–10</td></tr>
<tr><td>Senha que nunca expira</td><td>Senha vazada vale para sempre</td><td>Desmarcar</td></tr>
<tr><td>Contas e PCs esquecidos</td><td>Ninguém percebe quando alguém usa</td><td>Desabilitar e apagar</td></tr>
<tr><td>Objetos fora das OUs</td><td>Ficam sem as GPOs de segurança</td><td>Mover</td></tr>
<tr><td>GPOs abandonadas</td><td>Confusão (e às vezes configurações perigosas esquecidas)</td><td>Apagar</td></tr>
</table>
<p>O laboratório tem o ${B('🩺 Relatório de saúde do AD')} (no Server Manager), inspirado em ferramentas gratuitas reais de auditoria de AD, como o PingCastle e o Purple Knight. Ele dá uma nota de 0 a 100.</p>`,
        check: { q: 'Por que o estagiário não deve estar no Domain Admins?', options: ['Porque ele é estagiário', 'Se a conta ou o PC dele forem comprometidos, o atacante vira dono do domínio', 'Porque o grupo é pequeno', 'Não tem problema'], answer: 1, explain: 'Menor privilégio também vale para administradores.' },
      },
      {
        title: 'Investigando no Event Viewer',
        html: `
<p>O controlador de domínio registra tudo no log de <b>Security</b> (${B('📋 Eventos')} › ${M('Windows Logs › Security')}). Os eventos que todo admin deveria saber de cor:</p>
<table class="t">
<tr><th>ID</th><th>Significa</th></tr>
<tr><td><b>4624</b></td><td>logon com sucesso</td></tr>
<tr><td><b>4625</b></td><td>logon com falha (senha errada, conta desabilitada…)</td></tr>
<tr><td><b>4740</b></td><td>conta <b>bloqueada</b> (com o computador de origem)</td></tr>
<tr><td>4720</td><td>conta de usuário criada</td></tr>
<tr><td>4728 / 4732</td><td>membro adicionado a um grupo global / local (vigie o Domain Admins!)</td></tr>
</table>
<h3>🕵️ O caso de hoje</h3>
<p>A conta da <b>Maria</b> (Marketing) bloqueou de madrugada. Ela jura que estava dormindo. Alguém tentou a senha dela 5 vezes… mas de qual computador? O evento <b>4740</b> responde. No Event Viewer, use ${B('Filter Current Log...')} com o ID 4740, ou no PowerShell:</p>
<pre class="cli-sample">Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740}</pre>
<p>Descobriu o PC? Na vida real, o próximo passo é investigar aquele computador e quem estava nele. No laboratório, desbloqueie a Maria e siga com a faxina.</p>`,
        check: { q: 'Qual evento mostra de qual computador vieram as tentativas que bloquearam a conta?', options: ['4624', '4720', '4740', '4728'], answer: 2, explain: '4740 inclui o "Caller Computer Name".' },
      },
    ],
    quiz: [
      { q: 'Qual evento registra logon com falha?', options: ['4624', '4625', '4740', '4720'], answer: 1, explain: '4625 = falha; 4624 = sucesso.' },
      { q: 'O que fazer com a conta Guest?', options: ['Dar senha forte', 'Desabilitar', 'Colocar no Domain Admins', 'Mover para Users'], answer: 1, explain: 'Ela não deve ser usada.' },
      { q: 'Contas de serviço (svc.*) devem ficar…', options: ['No container Users', 'Numa OU própria, documentadas', 'No Domain Admins', 'Desabilitadas sempre'], answer: 1, explain: 'Organizadas e identificáveis.' },
    ],
    mission: {
      goal: 'Descubra de onde veio o bloqueio da Maria e leve o Relatório de saúde do AD a 100/100.',
      steps: [
        `Abra ${B('📋 Eventos')} › ${M('Windows Logs › Security')} e filtre pelo ID <code>4740</code>. Anote o computador de origem.`,
        `Desbloqueie a Maria (ADUC › Marketing › Maria Lima › Account › Unlock).`,
        `Abra ${B('🩺 Relatório de saúde do AD')} (no Server Manager) e corrija cada item: tire o Bruno do <b>Domain Admins</b>, desabilite o <b>Guest</b>, desmarque "Password never expires" do Roberto, apague o <b>usuario teste</b> e o <b>PC-ANTIGO</b>, apague a GPO <b>Teste GPO Bruno</b>.`,
        `Crie a OU <code>Contas de Servico</code> dentro de CafeBrasil e mova o <b>svc.backup</b> para lá.`,
        'Reabra o relatório até ver 100/100.',
      ],
      cli: '<code>Get-WinEvent -FilterHashtable @{LogName=\'Security\'; Id=4740}</code> · <code>Remove-ADGroupMember "Domain Admins" -Members bruno.costa</code> · <code>Disable-ADAccount Guest</code>',
      tasks: [
        answer('origem-4740', 'De qual computador vieram as tentativas que bloquearam a Maria?', 'nome do PC', (a) => norm(a) === 'pc-joao', 'PC-JOAO'),
        { text: 'Maria desbloqueada', check: (d) => user(d, 'maria.lima')?.attrs.lockedOut === false },
        { text: 'Bruno fora do Domain Admins', check: (d) => !d.membersOf('Domain Admins', true).some((m) => m.attrs.sam === 'bruno.costa') },
        { text: 'Guest desabilitado e Roberto sem "senha nunca expira"', check: (d) => user(d, 'Guest')?.attrs.enabled === false && user(d, 'roberto.alves')?.attrs.neverExpires === false },
        { text: 'usuario teste, PC-ANTIGO e "Teste GPO Bruno" apagados', check: (d) => !user(d, 'teste') && !comp(d, 'PC-ANTIGO') && !Object.values(d.gpos).some((g) => g.name === 'Teste GPO Bruno') },
        { text: 'svc.backup na OU Contas de Servico', check: (d) => inOU(d, user(d, 'svc.backup'), 'CafeBrasil/Contas de Servico') },
        { text: 'Relatório de saúde do AD com nota 100', check: (d) => analyze(d).score === 100 },
      ],
      hints: [
        'No Event Viewer, clique no evento 4740 para ver os detalhes: o computador de origem aparece na mensagem.',
        'O Domain Admins fica no container Users. Clique duplo nele › Members › selecione o Bruno › Remove.',
        'Apagar usuário/computador: botão direito › Delete. Apagar GPO: GPMC › Group Policy Objects › botão direito › Delete.',
      ],
    },
  },
];

export const MODULE7 = [
  // =====================================================================
  {
    id: 'final', module: 'Projeto final', emoji: '🏆', title: 'Projeto final: nova área Jurídico', minutes: 45,
    pages: [
      {
        title: 'O briefing',
        html: `
<p>A Café Brasil contratou um <b>departamento Jurídico</b>. Você é o administrador e precisa deixar tudo pronto para segunda-feira. Não há passo a passo: use o que aprendeu. Você pode usar as telas, o PowerShell ou os dois.</p>
<div class="lab-map">
<b>📋 Pedido do gestor</b><br>
1. Uma OU <b>Juridico</b> para o novo setor (dentro de Usuarios).<br>
2. Contas de <b>Marcos Prado</b> (<code>marcos.prado</code>, Advogado) e <b>Lara Nunes</b> (<code>lara.nunes</code>, Assistente Jurídica), habilitadas, departamento <b>Juridico</b>, trocando a senha no primeiro logon.<br>
3. Grupos no padrão <b>AGDLP</b>: um GG para as pessoas (<code>GG_Juridico</code>) e um DL de modificação para a pasta (<code>DL_Juridico_M</code>).<br>
4. Pasta <code>\\\\FS01\\Juridico</code> (em <code>D:\\Dados\\Juridico</code>): o Jurídico lê e grava; a <b>Diretoria só lê</b>; mais ninguém acessa.<br>
5. A unidade <b>J:</b> apontando para a pasta, só para o pessoal do Jurídico.<br>
6. O computador novo <b>PC-JURIDICO1</b> (já entrou no domínio) recebendo as políticas das estações (USB bloqueado).<br>
7. O sistema de processos responde no nome <code>juridico-app</code> → <b>192.168.10.50</b>.
</div>
<h3>🧮 Como é a nota</h3>
<p>Cada item vale pontos (veja na missão). Cada dica aberta custa <b>5 pontos</b>. Se desistir, a nota vira 0, mas você pode estudar a resposta. A correção testa o <b>comportamento</b> (quem consegue acessar o quê), então caminhos diferentes do gabarito também valem.</p>`,
      },
      {
        title: 'Cola rápida (sem dicas grátis 😉)',
        html: `
<table class="t">
<tr><th>Tarefa</th><th>Onde</th></tr>
<tr><td>OU, usuário, grupo, mover</td><td>ADUC (botão direito) · New-ADOrganizationalUnit, New-ADUser, New-ADGroup, Move-ADObject</td></tr>
<tr><td>Aninhar grupos</td><td>Properties › Members · Add-ADGroupMember</td></tr>
<tr><td>Pasta e permissões</td><td>File and Storage Services · New-SmbShare, icacls</td></tr>
<tr><td>Testar acesso</td><td>Effective Access · Estação de trabalho · Test-LabAccess</td></tr>
<tr><td>Unidade de rede</td><td>GPMC › Edit › Drive Maps (item-level targeting)</td></tr>
<tr><td>Políticas de estação</td><td>Em qual OU estão as estações? 🙂</td></tr>
<tr><td>DNS</td><td>DNS Manager · Add-DnsServerResourceRecordA</td></tr>
</table>
<p>Lembretes: o share pode ficar aberto (Authenticated Users) e o controle fica no NTFS; a Diretoria já tem o grupo <code>GG_Diretoria</code>; e a GPO <b>Mapear unidades</b> já existe e já está vinculada em Usuarios.</p>
<p>Boa sorte! 🍀</p>`,
      },
    ],
    quiz: [],
    mission: {
      scored: true,
      goal: 'Monte toda a área Jurídico conforme o briefing. A nota vai subindo conforme você cumpre os itens.',
      cli: 'Tudo pode ser feito pelas telas ou pelo PowerShell.',
      tasks: [
        { text: 'OU Juridico dentro de Usuarios', points: 10, check: (d) => !!ou(d, 'CafeBrasil/Usuarios/Juridico') },
        { text: 'marcos.prado e lara.nunes na OU Juridico, habilitados, departamento Juridico, com troca de senha', points: 15, check: (d) => ['marcos.prado', 'lara.nunes'].every((s) => { const u = user(d, s); return inOU(d, u, 'CafeBrasil/Usuarios/Juridico') && u.attrs.enabled && /^jur[ií]dico$/i.test(u.attrs.department) && (u.attrs.mustChange || u.attrs.pwdLastSet === 0 || u.attrs.lastLogon); }) },
        { text: 'GG_Juridico (Global) com os dois', points: 10, check: (d) => { const g = group(d, 'GG_Juridico'); return g?.attrs.scope === 'Global' && ['marcos.prado', 'lara.nunes'].every((s) => isMember(d, g, user(d, s))); } },
        { text: 'DL_Juridico_M (Domain Local) contendo o GG_Juridico', points: 10, check: (d) => { const g = group(d, 'DL_Juridico_M'); return g?.attrs.scope === 'DomainLocal' && isMember(d, g, group(d, 'GG_Juridico')); } },
        { text: 'Pasta Juridico: Jurídico grava, Diretoria só lê, Comercial nada', points: 20, check: (d) => !!d.shares.juridico && can(d, 'marcos.prado', 'Juridico', 'write') && can(d, 'lara.nunes', 'Juridico', 'write') && can(d, 'roberto.alves', 'Juridico', 'read') && !can(d, 'roberto.alves', 'Juridico', 'write') && !can(d, 'joao.silva', 'Juridico', 'read') && !can(d, 'maria.lima', 'Juridico', 'read') },
        { text: 'Unidade J: → \\\\FS01\\Juridico só para o Jurídico', points: 15, check: (d) => String(rs(d, 'marcos.prado').driveMaps?.J?.path ?? '').toLowerCase() === '\\\\fs01\\juridico' && !rs(d, 'maria.lima').driveMaps?.J },
        { text: 'PC-JURIDICO1 na OU Computadores, com USB bloqueado', points: 10, check: (d) => inOU(d, comp(d, 'PC-JURIDICO1'), 'CafeBrasil/Computadores') && rs(d, 'PC-JURIDICO1').usbBlock === true },
        { text: 'juridico-app.cafebrasil.local → 192.168.10.50', points: 10, check: (d) => resolvesTo(d, 'juridico-app', '192.168.10.50') },
      ],
      hints: [
        'Pasta: Share aberto (Authenticated Users), NTFS com DL_Juridico_M = Modify e um DL de leitura (com GG_Diretoria dentro) = Read & execute.',
        'J: é mais um item na GPO "Mapear unidades", com item-level targeting no GG_Juridico.',
        'O PC-JURIDICO1 entrou no domínio sem pré-criação: ele está no container Computers. Mova para a OU Computadores.',
      ],
    },
  },
];
