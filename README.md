<div align="center">

<img src="icon.svg" width="88" alt="Crachá" />

# Crachá

**Aprenda Active Directory do zero, num domínio de verdade.**

Um **Active Directory simulado no navegador**, com as telas organizadas como as do Windows Server (Active Directory Users and Computers, Group Policy Management, DNS Manager, compartilhamentos, Event Viewer) e um **PowerShell que entende os cmdlets reais** (`Get-ADUser -Filter`, pipeline, `Import-Csv`, `ForEach-Object`…). Tudo vem com uma **aula de 19 capítulos** para quem nunca administrou um domínio, que termina num projeto final com nota.

[![CI](https://github.com/GabrielDlara22/cracha/actions/workflows/deploy.yml/badge.svg)](https://github.com/GabrielDlara22/cracha/actions)
![zero dependências](https://img.shields.io/badge/depend%C3%AAncias-0-4cc2ff)
![testes](https://img.shields.io/badge/testes-40-3ddc97)
![licença](https://img.shields.io/badge/licen%C3%A7a-MIT-5aa9ff)

### [▶ Abrir a aula](https://gabrieldlara22.github.io/cracha)

<img src="docs/aduc.jpg" alt="Crachá: aula ao lado do Active Directory Users and Computers" width="900" />

</div>

---

## A ideia

Active Directory é a ferramenta que mais aparece em vaga de suporte e infraestrutura: criar usuário, resetar senha, desbloquear conta, dar acesso a pasta, configurar GPO. Mas quem está começando não tem onde treinar. Montar um laboratório exige servidor, licença, máquinas virtuais e muita paciência, e ninguém deixa o estagiário "testar" no AD de produção.

O Crachá resolve isso com duas coisas juntas:

1. **Um domínio funcional**, simulado de verdade: OUs e DNs, usuários com todas as opções de conta, **grupos com as regras de escopo** (Global, Domain Local, Universal), política de senha e **bloqueio por tentativas**, logon com troca obrigatória de senha, **GPOs com LSDOU, Block Inheritance, Enforced e filtro de segurança**, permissões **Share + NTFS com Deny**, DNS com A e CNAME, log de eventos (4624/4625/4740) e um relatório de saúde do domínio.
2. **Uma aula para quem não sabe absolutamente nada**, com analogias (domínio = crachá da empresa, DN = endereço, AGDLP = receita de bolo), perguntinhas no meio do texto, teste rápido e uma **missão prática em cada capítulo**, corrigida automaticamente olhando o estado do AD (quem consegue logar, quem abre qual pasta, qual GPO chega em quem).

## A aula

São **19 capítulos em 7 módulos**, cada um dividido em páginas curtas: o conceito, por que ele existe, um caso do dia a dia de uma empresa e os erros mais comuns.

| Módulo | Capítulos | Na prática |
|---|---|---|
| **1 · Fundamentos do AD** | Domínio e AD · OUs e DN · Contas de usuário · Senhas e bloqueio · Grupos e AGDLP · Contas de computador | montar a árvore de OUs da empresa, criar o funcionário novo e fazer o primeiro logon dele, atender o chamado "minha conta bloqueou" |
| **2 · Pastas e permissões** | Share × NTFS · Permissão efetiva, Deny e menor privilégio | criar `\\FS01\Financeiro` no padrão AGDLP e consertar a pasta que "todo mundo" conseguia ler (sem cair na armadilha do Deny) |
| **3 · Group Policy** | O que é GPO e LSDOU · Mapear unidades · Bloqueios (USB, Painel, CMD) · Block Inheritance, Enforced e filtro · Política de senhas | papel de parede, unidades P: e F: com *item-level targeting*, liberar o CMD só para a TI, impressora só para a Diretoria |
| **4 · DNS** | A lista telefônica do domínio | registros A e CNAME, corrigir o IP da impressora, testar com `nslookup` |
| **5 · PowerShell** | Consultar e alterar em massa · Criar usuários em lote a partir de CSV | `Get-ADUser … \| Set-ADUser`, `Search-ADAccount`, `Import-Csv -Delimiter ";" \| ForEach-Object { New-ADUser … }` |
| **6 · Dia a dia e segurança** | Admissão e desligamento · Auditoria e saúde do AD | *Copy* de usuário, checklist de desligamento, investigar no Event Viewer de qual PC veio o bloqueio e levar o relatório de saúde a 100/100 |
| **7 · Projeto final** | Nova área: Jurídico | **sem passo a passo**, com nota de 0 a 100 (cada dica custa pontos) |

Cada missão traz o **passo a passo nas telas** (ex.: *botão direito em Usuarios › New › User*), o **comando equivalente no PowerShell**, dicas progressivas e o botão **"Digitar a resposta no PowerShell"**, que executa a solução linha por linha.

## As ferramentas: iguais às do Windows Server

Os nomes ficam em inglês, como aparecem no servidor, para o aluno reconhecer tudo no primeiro dia de trabalho. Quase toda ação fica no **botão direito**, como no Windows.

| Ferramenta | O que tem |
|---|---|
| **Server Manager** | Dashboard com os papéis (AD DS, DNS, File and Storage), menu **Tools** e Local Server |
| **Active Directory Users and Computers** | Árvore + lista, seleção múltipla, *New › User / Group / OU / Computer*, **Copy...**, *Reset Password* (com *Unlock*), *Move*, *Disable/Enable*, *Add to a group*, *Find*, e as janelas de propriedades com as abas General, Account, Organization, Member Of e Object |
| **Group Policy Management** | Links por OU com *Link Order*, *Enforced*, *Link Enabled*, **Block Inheritance**, aba *Group Policy Inheritance*, *Scope* com **Security Filtering**, *Details* (GPO Status) e *Settings* |
| **Group Policy Management Editor** | Computer/User Configuration com Account Policies, Security Options, Administrative Templates (USB, Painel de Controle, CMD, papel de parede) e Preferences (**Drive Maps** e **Printers** com *item-level targeting*) |
| **DNS Manager** | Zona integrada ao AD com SOA, NS, SRV, *New Host (A)*, *New Alias (CNAME)* e edição de registros |
| **File and Storage Services** | *New Share Wizard*, **Share Permissions**, **Security (NTFS)** e a aba **Effective Access** que explica *por que* alguém consegue (ou não) abrir a pasta |
| **Event Viewer** | Log de segurança com 4624, 4625 e **4740** (com o *Caller Computer Name*), filtro por ID |
| **PowerShell** | Mais de 80 cmdlets dos módulos ActiveDirectory, GroupPolicy, DnsServer e SmbShare, `gpresult`, `nslookup`, `icacls`, `net user` |
| **💻 Estação de trabalho** | Ferramenta extra: faz logon como qualquer funcionário num PC da empresa e mostra o que o DC conferiu, as unidades mapeadas, impressoras e o que a GPO bloqueou |

<table>
<tr>
<td><img src="docs/gpo-editor.jpg" alt="Group Policy Management Editor" /><br><sub><i>Group Policy Management Editor</i>: Drive Maps com <i>item-level targeting</i></sub></td>
<td><img src="docs/gpmc.jpg" alt="Group Policy Management" /><br><sub>GPMC: <i>Group Policy Inheritance</i> da OU TI, com Block Inheritance e Enforced</sub></td>
</tr>
<tr>
<td><img src="docs/estacao.jpg" alt="Estação de trabalho" /><br><sub>Estação de trabalho: logon da Maria, unidade P: e o CMD bloqueado pela GPO</sub></td>
<td><img src="docs/permissoes.jpg" alt="Effective Access" /><br><sub><i>Effective Access</i>: o Diretor lê, mas não grava, e o motivo aparece</sub></td>
</tr>
<tr>
<td><img src="docs/powershell.jpg" alt="PowerShell" /><br><sub>PowerShell: criando 4 funcionários a partir da planilha do RH</sub></td>
<td><img src="docs/propriedades.jpg" alt="Properties" /><br><sub>Propriedades do usuário, aba Account</sub></td>
</tr>
</table>

Cada ação feita pelas telas mostra, na barra de status, **o comando PowerShell equivalente**. É assim que o aluno aprende as duas formas ao mesmo tempo.

## O laboratório

A empresa fictícia **Café Brasil** tem o domínio `cafebrasil.local`:

```
DC01  (192.168.10.5)   controlador de domínio + DNS
FS01  (192.168.10.6)   servidor de arquivos (\\FS01\Publico, \\FS01\Financeiro…)
PC-ANA, PC-JOAO, PC-MARIA, PC-PAULA, NB-DIRETOR, PC-BRUNO, PC-CARLA, PC-ANTIGO
Senha de quase todas as contas: CafeBrasil@2026
```

O domínio começa **do jeito que um estagiário deixou**: todo mundo no container *Users*, o estagiário no *Domain Admins*, a conta *Guest* habilitada, sem bloqueio por tentativas, um PC com Windows 7 esquecido, GPO abandonada… O relatório de saúde começa em **5/100**. Ao longo do curso você arruma tudo isso.

Além da aula, o **🧪 Laboratório livre** dá o mesmo domínio bagunçado, só seu, para testar o que quiser.

### PowerShell: o que funciona

```powershell
# usuários, grupos, OUs e computadores
Get-ADUser -Filter "Department -eq 'Financeiro'" -Properties Title | Format-Table Name,Title
Search-ADAccount -LockedOut | Unlock-ADAccount
Get-ADUser -Filter * -SearchBase "OU=Marketing,OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local" | Set-ADUser -Department Marketing
New-ADGroup DL_Financeiro_M -GroupScope DomainLocal ; Add-ADGroupMember DL_Financeiro_M -Members GG_Financeiro
Get-ADGroupMember DL_Financeiro_M -Recursive

# em lote
$senha = ConvertTo-SecureString "Bem-vindo@2026" -AsPlainText -Force
Import-Csv C:\RH\novos-filial.csv -Delimiter ";" | ForEach-Object { New-ADUser -Name "$($_.Nome) $($_.Sobrenome)" -SamAccountName $_.Login -AccountPassword $senha -Enabled $true }

# GPO, DNS, pastas e diagnóstico
New-GPO "Mapear unidades" | New-GPLink -Target "OU=Usuarios,OU=CafeBrasil,DC=cafebrasil,DC=local"
Set-GPInheritance -Target "OU=TI,…" -IsBlocked Yes ; Set-GPPermission … -PermissionLevel GpoRead -Replace
gpresult /r /user ana.souza /s PC-ANA
Add-DnsServerResourceRecordCName -ZoneName cafebrasil.local -Name sistema -HostNameAlias erp.cafebrasil.local
icacls D:\Dados\Financeiro /grant "CAFEBRASIL\DL_Financeiro_M:(OI)(CI)M"
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740}
```

O shell tem pipeline de objetos, `-Filter` com `-eq/-like/-and/-or`, `Where-Object`, `Select-Object` (inclusive propriedades calculadas), `Sort-Object`, `Measure-Object`, `Group-Object`, `ForEach-Object`, variáveis, `$( )` dentro de aspas, `(Get-Date).AddDays(-90)`, `Tab` para completar e `Get-Help`. Os erros aparecem como no PowerShell, **com uma dica em português** (ex.: o clássico "Department veio vazio porque faltou `-Properties Department`").

> Comandos marcados como *Lab* (`Set-LabGPDriveMap`, `Test-LabAccess`, `Test-LabLogon`…) existem só no laboratório, para fazer pelo console o que no Windows real se faz pelo editor de GPO ou sentando no PC do usuário.

## Rodando

Não há nada para instalar: é HTML, CSS e JavaScript puro, sem dependências.

```bash
git clone https://github.com/GabrielDlara22/cracha.git
cd cracha
npm start            # http://localhost:5173
npm test             # 40 testes (node --test), inclusive a resposta de cada capítulo
```

Também dá para abrir com qualquer servidor estático (`npx serve`, `python -m http.server`). O progresso fica salvo no navegador (`localStorage`).

## Como foi feito

```
src/
├─ core/
│  ├─ directory.js   o "AD": objetos, DN, grupos e escopos, senha/bloqueio, logon,
│  │                 GPO (LSDOU, Block Inheritance, Enforced, filtro), Share+NTFS, DNS
│  ├─ ps.js          o PowerShell: léxico, pipeline, -Filter, Where/ForEach, 80+ cmdlets
│  ├─ health.js      relatório de saúde do domínio
│  └─ lab.js         o domínio inicial da Café Brasil (bagunçado de propósito)
├─ lessons/          os 19 capítulos, o passo a passo e a resposta oficial (em PowerShell)
└─ ui/               ADUC, GPMC + editor, DNS, pastas, Event Viewer, PowerShell e a estação
```

- A correção de cada missão olha o **resultado** e não o caminho: `d.access('roberto.alves', 'Financeiro', 'write')`, `d.rsop(maria).settings.noCmd`, `d.resolve('sistema')`. Por isso qualquer forma certa de resolver vale, pelas telas ou pelo PowerShell.
- As telas gravam direto no diretório, com **desfazer automático** se der erro (e o erro aparece como no Windows, com a explicação em português).
- O teste mais importante aplica a resposta oficial de cada capítulo em sequência e confere que todas as tarefas são cumpridas, e que nenhuma missão já começa resolvida.

## Aviso

Projeto educacional, sem nenhuma ligação com a Microsoft. Active Directory, Windows Server e PowerShell são marcas da Microsoft Corporation; aqui só reproduzimos a organização das telas e a sintaxe dos comandos para fins de estudo. Não há código, ícones ou imagens da Microsoft.

## Licença

[MIT](LICENSE)
