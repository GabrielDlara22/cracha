// Preparação (setup) e resposta oficial (solution, em PowerShell) de cada capítulo.
// O teste automático aplica as respostas em sequência: cada capítulo parte do anterior resolvido.
import { OU } from './kit.js';
import { LAB_PASSWORD } from '../core/lab.js';

const PW = (s) => `(ConvertTo-SecureString "${s}" -AsPlainText -Force)`;
const USR = OU('Usuarios', 'CafeBrasil');
const GRP = OU('Grupos', 'CafeBrasil');
const PCS = OU('Computadores', 'CafeBrasil');

/** Erra a senha de propósito para gerar bloqueio/eventos. */
const badLogons = (d, sam, pc, n) => { for (let i = 0; i < n; i++) d.logon(sam, pc, 'errada123'); };

export const SCRIPTS = {
  dominio: {
    solution: 'Get-ADUser ana.souza -Properties Title',
  },

  ous: {
    solution: `New-ADOrganizationalUnit -Name CafeBrasil -Path "DC=cafebrasil,DC=local"
New-ADOrganizationalUnit -Name Usuarios -Path "${OU('CafeBrasil')}"
New-ADOrganizationalUnit -Name Computadores -Path "${OU('CafeBrasil')}"
New-ADOrganizationalUnit -Name Grupos -Path "${OU('CafeBrasil')}"
New-ADOrganizationalUnit -Name Financeiro -Path "${USR}"
New-ADOrganizationalUnit -Name Comercial -Path "${USR}"`,
  },

  usuarios: {
    setup: (d) => { for (const n of ['Marketing', 'RH', 'TI', 'Diretoria', 'Filial Rio']) if (!d.all('ou').some((o) => o.name === n)) d.addOU(n, USR); },
    solution: `Get-ADUser ana.souza | Move-ADObject -TargetPath "${OU('Financeiro', 'Usuarios', 'CafeBrasil')}"
Get-ADUser joao.silva | Move-ADObject -TargetPath "${OU('Comercial', 'Usuarios', 'CafeBrasil')}"
New-ADUser -Name "Lucas Ferreira" -GivenName Lucas -Surname Ferreira -SamAccountName lucas.ferreira -UserPrincipalName lucas.ferreira@cafebrasil.local -Title "Assistente Financeiro" -Department Financeiro -Path "${OU('Financeiro', 'Usuarios', 'CafeBrasil')}" -AccountPassword ${PW(LAB_PASSWORD)} -Enabled $true -ChangePasswordAtLogon $true
Test-LabLogon -User lucas.ferreira -Computer PC-ANA -Password ${LAB_PASSWORD} -NewPassword Fin#Nova2026`,
  },

  senhas: {
    setup: (d) => {
      // a equipe terminou de arrumar os usuários e a TI ligou o bloqueio de conta
      const moves = { 'maria.lima': 'Marketing', 'paula.martins': 'RH', 'roberto.alves': 'Diretoria', 'bruno.costa': 'TI', 'pedro.santos': 'Comercial', 'carla.mendes': 'Filial Rio' };
      for (const [sam, o] of Object.entries(moves)) { const u = d.find(sam, ['user']); const target = d.all('ou').find((x) => x.name === o); if (u && target) u.parent = target.guid; }
      d.gpo('Default Domain Policy').settings.computer.passwordPolicy.lockoutThreshold = 5;
      badLogons(d, 'paula.martins', 'PC-PAULA', 5);
    },
    solution: `Unlock-ADAccount -Identity paula.martins
Test-LabLogon -User paula.martins -Computer PC-PAULA -Password ${LAB_PASSWORD}
Set-ADAccountPassword -Identity joao.silva -Reset -NewPassword ${PW('Temp@2026')}
Set-ADUser -Identity joao.silva -ChangePasswordAtLogon $true`,
  },

  grupos: {
    solution: `New-ADGroup -Name GG_Financeiro -GroupScope Global -GroupCategory Security -Path "${GRP}"
New-ADGroup -Name GG_Comercial -GroupScope Global -GroupCategory Security -Path "${GRP}"
New-ADGroup -Name DL_Financeiro_M -GroupScope DomainLocal -GroupCategory Security -Path "${GRP}" -Description "Modificar a pasta Financeiro"
Add-ADGroupMember -Identity GG_Financeiro -Members ana.souza,lucas.ferreira
Add-ADGroupMember -Identity GG_Comercial -Members joao.silva,pedro.santos
Add-ADGroupMember -Identity DL_Financeiro_M -Members GG_Financeiro`,
  },

  computadores: {
    setup: (d) => {
      for (const [g, m] of [['GG_Marketing', 'maria.lima'], ['GG_RH', 'paula.martins'], ['GG_TI', 'bruno.costa'], ['GG_Diretoria', 'roberto.alves'], ['GG_FilialRio', 'carla.mendes']]) {
        if (!d.find(g, ['group'])) d.addGroup({ name: g, scope: 'Global', path: GRP });
        d.member(g, m, true);
      }
    },
    solution: `New-ADOrganizationalUnit -Name Servidores -Path "${OU('CafeBrasil')}"
Get-ADComputer FS01 | Move-ADObject -TargetPath "${OU('Servidores', 'CafeBrasil')}"
Get-ADComputer -Filter "Name -like 'PC-*' -or Name -like 'NB-*'" -SearchBase "CN=Computers,DC=cafebrasil,DC=local" | Move-ADObject -TargetPath "${PCS}"
Disable-ADAccount -Identity PC-ANTIGO
New-ADComputer -Name PC-LUCAS -Path "${PCS}"`,
  },

  'share-ntfs': {
    solution: `New-SmbShare -Name Financeiro -Path D:\\Dados\\Financeiro -FullAccess "Authenticated Users"
icacls D:\\Dados\\Financeiro /grant "CAFEBRASIL\\DL_Financeiro_M:(OI)(CI)M"
Test-LabAccess -User ana.souza -Share Financeiro -Write
Test-LabAccess -User joao.silva -Share Financeiro`,
  },

  permissoes: {
    setup: (d) => { d.share('Financeiro').ntfs.push({ principal: d.resolvePrincipal('Domain Users'), rights: 'R', type: 'Allow' }); },
    solution: `New-ADGroup -Name DL_Financeiro_R -GroupScope DomainLocal -Path "${GRP}" -Description "Ler a pasta Financeiro"
Add-ADGroupMember -Identity DL_Financeiro_R -Members GG_Diretoria
icacls D:\\Dados\\Financeiro /remove "CAFEBRASIL\\Domain Users"
icacls D:\\Dados\\Financeiro /grant "CAFEBRASIL\\DL_Financeiro_R:(OI)(CI)RX"`,
  },

  'gpo-intro': {
    solution: `New-GPO -Name "Papel de parede" -Comment "Fundo de tela padrão da empresa"
Set-GPRegistryValue -Name "Papel de parede" -Key "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -ValueName Wallpaper -Type String -Value "\\\\FS01\\Publico\\papel-de-parede.jpg"
New-GPLink -Name "Papel de parede" -Target "${USR}"
gpresult /r /user maria.lima /s PC-MARIA`,
  },

  'gpo-drives': {
    solution: `New-GPO -Name "Mapear unidades"
Set-LabGPDriveMap -Name "Mapear unidades" -Letter P -Path \\\\FS01\\Publico -Label Publico
Set-LabGPDriveMap -Name "Mapear unidades" -Letter F -Path \\\\FS01\\Financeiro -Label Financeiro -TargetGroup GG_Financeiro
New-GPLink -Name "Mapear unidades" -Target "${USR}"
Test-LabLogon -User ana.souza -Computer PC-ANA -Password ${LAB_PASSWORD}`,
  },

  'gpo-bloqueios': {
    solution: `New-GPO -Name "Seguranca - Estacoes"
Set-GPRegistryValue -Name "Seguranca - Estacoes" -Key "HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices" -ValueName Deny_All -Type DWord -Value 1
Set-GPRegistryValue -Name "Seguranca - Estacoes" -Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -ValueName InactivityTimeoutSecs -Type DWord -Value 600
New-GPLink -Name "Seguranca - Estacoes" -Target "${PCS}"
New-GPO -Name "Usuarios - Restricoes"
Set-GPRegistryValue -Name "Usuarios - Restricoes" -Key "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer" -ValueName NoControlPanel -Type DWord -Value 1
Set-GPRegistryValue -Name "Usuarios - Restricoes" -Key "HKCU\\Software\\Policies\\Microsoft\\Windows\\System" -ValueName DisableCMD -Type DWord -Value 1
New-GPLink -Name "Usuarios - Restricoes" -Target "${USR}"`,
  },

  'gpo-heranca': {
    solution: `Set-GPInheritance -Target "${OU('TI', 'Usuarios', 'CafeBrasil')}" -IsBlocked Yes
Set-GPLink -Name "Mapear unidades" -Target "${USR}" -Enforced Yes
New-GPO -Name "Impressora Diretoria"
Set-LabGPPrinter -Name "Impressora Diretoria" -Path \\\\FS01\\HP-Diretoria
New-GPLink -Name "Impressora Diretoria" -Target "${USR}"
Set-GPPermission -Name "Impressora Diretoria" -TargetName GG_Diretoria -TargetType Group -PermissionLevel GpoApply
Set-GPPermission -Name "Impressora Diretoria" -TargetName "Authenticated Users" -TargetType Group -PermissionLevel GpoRead -Replace`,
  },

  'gpo-senha': {
    setup: (d) => {
      const g = d.newGPO('Senha Forte - TI', { comment: 'criada pelo Bruno' });
      g.settings.computer.passwordPolicy = { minLength: 14, complexity: true, maxAgeDays: 60, historyCount: 24, lockoutThreshold: 3, lockoutMinutes: 30 };
      d.link(g.name, OU('TI', 'Usuarios', 'CafeBrasil'));
    },
    solution: `Set-ADDefaultDomainPasswordPolicy -Identity cafebrasil.local -MinPasswordLength 10 -ComplexityEnabled $true -MaxPasswordAge 90.00:00:00 -PasswordHistoryCount 24 -LockoutThreshold 5 -LockoutDuration 00:30:00
Remove-GPO -Name "Senha Forte - TI"`,
  },

  dns: {
    solution: `Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name erp -IPv4Address 192.168.20.10
Add-DnsServerResourceRecordCName -ZoneName cafebrasil.local -Name sistema -HostNameAlias erp.cafebrasil.local
Add-DnsServerResourceRecordCName -ZoneName cafebrasil.local -Name arquivos -HostNameAlias fs01.cafebrasil.local
Remove-DnsServerResourceRecord -ZoneName cafebrasil.local -Name impressora-fin -RRType A -Force
Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name impressora-fin -IPv4Address 192.168.10.61
nslookup sistema`,
  },

  'ps-basico': {
    setup: (d) => {
      const mk = OU('Marketing', 'Usuarios', 'CafeBrasil');
      for (const [sam, g, s] of [['julia.rocha', 'Julia', 'Rocha'], ['rafael.dias', 'Rafael', 'Dias']]) {
        if (d.find(sam, ['user'])) continue;
        const u = d.addUser({ name: `${g} ${s}`, sam, given: g, surname: s, path: mk, password: LAB_PASSWORD, title: 'Designer' });
        u.attrs.lastLogon = d.clock - 86400000;
        d.member('GG_Marketing', u, true);
      }
      d.find('maria.lima', ['user']).attrs.department = 'Mkt';
    },
    solution: `Get-ADUser -Filter * -SearchBase "${OU('Marketing', 'Usuarios', 'CafeBrasil')}" | Set-ADUser -Department Marketing
Get-ADUser -Filter "Enabled -eq $true" -SearchBase "${OU('Comercial', 'Usuarios', 'CafeBrasil')}" | Measure-Object
Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 | Format-Table Name,LastLogonDate`,
  },

  'ps-lote': {
    solution: `$senha = ConvertTo-SecureString "Bem-vindo@2026" -AsPlainText -Force
$novos = Import-Csv C:\\RH\\novos-filial.csv -Delimiter ";"
$novos | ForEach-Object { New-ADUser -Name "$($_.Nome) $($_.Sobrenome)" -GivenName $_.Nome -Surname $_.Sobrenome -SamAccountName $_.Login -UserPrincipalName "$($_.Login)@cafebrasil.local" -Title $_.Cargo -Department $_.Departamento -Path "${OU('Filial Rio', 'Usuarios', 'CafeBrasil')}" -AccountPassword $senha -Enabled $true -ChangePasswordAtLogon $true }
$novos | ForEach-Object { Add-ADGroupMember -Identity GG_FilialRio -Members $_.Login }
Get-ADGroupMember GG_FilialRio | Select-Object name`,
  },

  onboarding: {
    solution: `Disable-ADAccount -Identity pedro.santos
Set-ADUser -Identity pedro.santos -Description "Desligado em 04/12/2026 - chamado 4521"
Remove-ADGroupMember -Identity GG_Comercial -Members pedro.santos
New-ADOrganizationalUnit -Name Desligados -Path "${OU('CafeBrasil')}"
Get-ADUser pedro.santos | Move-ADObject -TargetPath "${OU('Desligados', 'CafeBrasil')}"
New-ADUser -Name "Fernanda Gomes" -GivenName Fernanda -Surname Gomes -SamAccountName fernanda.gomes -Instance (Get-ADUser ana.souza -Properties Department,Title) -Path "${OU('Financeiro', 'Usuarios', 'CafeBrasil')}" -AccountPassword ${PW(LAB_PASSWORD)} -Enabled $true -ChangePasswordAtLogon $true
Add-ADGroupMember -Identity GG_Financeiro -Members fernanda.gomes`,
  },

  seguranca: {
    setup: (d) => { badLogons(d, 'maria.lima', 'PC-JOAO', 5); },
    solution: `Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740}
Unlock-ADAccount -Identity maria.lima
Remove-ADGroupMember -Identity "Domain Admins" -Members bruno.costa
Disable-ADAccount -Identity Guest
Set-ADUser -Identity roberto.alves -PasswordNeverExpires $false
Remove-ADUser -Identity teste
Remove-ADComputer -Identity PC-ANTIGO
Remove-GPO -Name "Teste GPO Bruno"
New-ADOrganizationalUnit -Name "Contas de Servico" -Path "${OU('CafeBrasil')}"
Get-ADUser svc.backup | Move-ADObject -TargetPath "${OU('Contas de Servico', 'CafeBrasil')}"`,
  },

  final: {
    setup: (d) => { if (!d.find('PC-JURIDICO1', ['computer'])) { const c = d.addComputer({ name: 'PC-JURIDICO1', path: 'Computers' }); d.member('Domain Computers', c, true); } },
    solution: `New-ADOrganizationalUnit -Name Juridico -Path "${USR}"
New-ADUser -Name "Marcos Prado" -GivenName Marcos -Surname Prado -SamAccountName marcos.prado -Title Advogado -Department Juridico -Path "${OU('Juridico', 'Usuarios', 'CafeBrasil')}" -AccountPassword ${PW(LAB_PASSWORD)} -Enabled $true -ChangePasswordAtLogon $true
New-ADUser -Name "Lara Nunes" -GivenName Lara -Surname Nunes -SamAccountName lara.nunes -Title "Assistente Juridica" -Department Juridico -Path "${OU('Juridico', 'Usuarios', 'CafeBrasil')}" -AccountPassword ${PW(LAB_PASSWORD)} -Enabled $true -ChangePasswordAtLogon $true
New-ADGroup -Name GG_Juridico -GroupScope Global -Path "${GRP}"
Add-ADGroupMember -Identity GG_Juridico -Members marcos.prado,lara.nunes
New-ADGroup -Name DL_Juridico_M -GroupScope DomainLocal -Path "${GRP}"
New-ADGroup -Name DL_Juridico_R -GroupScope DomainLocal -Path "${GRP}"
Add-ADGroupMember -Identity DL_Juridico_M -Members GG_Juridico
Add-ADGroupMember -Identity DL_Juridico_R -Members GG_Diretoria
New-SmbShare -Name Juridico -Path D:\\Dados\\Juridico -FullAccess "Authenticated Users"
icacls D:\\Dados\\Juridico /grant "CAFEBRASIL\\DL_Juridico_M:(OI)(CI)M" /grant "CAFEBRASIL\\DL_Juridico_R:(OI)(CI)RX"
Set-LabGPDriveMap -Name "Mapear unidades" -Letter J -Path \\\\FS01\\Juridico -Label Juridico -TargetGroup GG_Juridico
Get-ADComputer PC-JURIDICO1 | Move-ADObject -TargetPath "${PCS}"
Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name juridico-app -IPv4Address 192.168.10.50`,
  },
};
