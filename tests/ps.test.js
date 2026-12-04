import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLab } from '../src/core/lab.js';
import { Shell, lex } from '../src/core/ps.js';

const sh = () => new Shell(createLab());
const ok = (s, line) => { const r = s.exec(line); assert.equal(r.error, false, `${line}\n${r.out}`); return r; };

test('léxico: aspas, parâmetros com dois-pontos, subexpressões e blocos', () => {
  const t = lex('Get-ADUser -Filter "Name -like \'A*\'" -Confirm:$false | Where-Object { $_.Enabled } ; (Get-Date).AddDays(-90)');
  assert.deepEqual(t.map((x) => x.t), ['word', 'param', 'str', 'param', 'pipe', 'word', 'block', 'semi', 'sub']);
  assert.equal(t[3].inline.name, 'false');
});

test('Get-ADUser: -Identity, -Filter no servidor e -Properties', () => {
  const s = sh();
  assert.match(ok(s, 'Get-ADUser ana.souza').out, /SamAccountName\s+: ana\.souza/);
  assert.doesNotMatch(ok(s, 'Get-ADUser ana.souza').out, /Department/);
  assert.match(ok(s, 'Get-ADUser ana.souza -Properties Department').out, /Department\s+: Financeiro/);
  assert.match(ok(s, 'Get-ADUser -Filter "Department -eq \'Comercial\'" | Measure-Object').out, /Count\s+: 2/);
  assert.match(ok(s, 'Get-ADUser -Filter "Enabled -eq $false" | Select-Object -ExpandProperty SamAccountName').out, /krbtgt/);
});

test('aviso quando a propriedade não veio (faltou -Properties)', () => {
  const r = ok(sh(), 'Get-ADUser -Filter * | Where-Object { $_.Department -eq "Comercial" }');
  assert.match(r.hint, /-Properties Department/);
});

test('pipeline altera em massa e ForEach-Object com $_ e $( )', () => {
  const s = sh();
  ok(s, 'New-ADOrganizationalUnit -Name Teste');
  ok(s, 'Get-ADUser -Filter "Department -eq \'Comercial\'" | Move-ADObject -TargetPath "OU=Teste,DC=cafebrasil,DC=local"');
  assert.match(ok(s, 'Get-ADUser -Filter * -SearchBase "OU=Teste,DC=cafebrasil,DC=local" | Measure-Object').out, /Count\s+: 2/);
  ok(s, '$s = ConvertTo-SecureString "Bem-vindo@2026" -AsPlainText -Force');
  ok(s, 'Import-Csv C:\\RH\\novos-filial.csv -Delimiter ";" | ForEach-Object { New-ADUser -Name "$($_.Nome) $($_.Sobrenome)" -SamAccountName $_.Login -Path "OU=Teste,DC=cafebrasil,DC=local" -AccountPassword $s -Enabled $true }');
  assert.equal(s.d.find('caio.moreira').name, 'Caio Moreira');
  assert.equal(s.d.find('caio.moreira').attrs.enabled, true);
});

test('erros do AD com dica em português', () => {
  const s = sh();
  let r = s.exec('Get-ADUser naoexiste');
  assert.equal(r.error, true); assert.match(r.out, /Cannot find an object/); assert.ok(r.hint);
  r = s.exec('New-ADUser -Name X -AccountPassword "Senha@123"');
  assert.match(r.hint, /ConvertTo-SecureString/);
  r = s.exec('Get-ADUsr');
  assert.match(r.out, /not recognized/);
  r = s.exec('Import-Csv C:\\RH\\novos-filial.csv');
  assert.match(r.hint, /Delimiter/);
});

test('GPO pelo PowerShell: criar, vincular, impor e gpresult', () => {
  const s = sh();
  ok(s, 'New-ADOrganizationalUnit Usuarios');
  ok(s, 'Get-ADUser maria.lima | Move-ADObject -TargetPath "OU=Usuarios,DC=cafebrasil,DC=local"');
  ok(s, 'New-GPO "Sem CMD" | New-GPLink -Target "OU=Usuarios,DC=cafebrasil,DC=local"');
  ok(s, 'Set-GPRegistryValue -Name "Sem CMD" -Key "HKCU\\Software\\Policies\\Microsoft\\Windows\\System" -ValueName DisableCMD -Type DWord -Value 1');
  assert.equal(s.d.rsop(s.d.find('maria.lima')).settings.noCmd, true);
  assert.match(ok(s, 'gpresult /r /user maria.lima /s PC-MARIA').out, /Sem CMD/);
  ok(s, 'Set-GPLink -Name "Sem CMD" -Target "OU=Usuarios,DC=cafebrasil,DC=local" -Enforced Yes');
  assert.equal(s.d.links.find((l) => l.gpo === s.d.gpo('Sem CMD').guid).enforced, true);
});

test('DNS, compartilhamento e icacls', () => {
  const s = sh();
  ok(s, 'Add-DnsServerResourceRecordA -ZoneName cafebrasil.local -Name erp -IPv4Address 192.168.20.10');
  assert.match(ok(s, 'nslookup erp').out, /192\.168\.20\.10/);
  ok(s, 'New-SmbShare -Name Fin -Path D:\\Fin -FullAccess "Authenticated Users"');
  ok(s, 'icacls D:\\Fin /grant "CAFEBRASIL\\Domain Users:(OI)(CI)RX"');
  assert.match(ok(s, 'Test-LabAccess -User ana.souza -Share Fin').out, /PERMITIDO/);
  assert.match(ok(s, 'Test-LabAccess -User ana.souza -Share Fin -Write').out, /NEGADO/);
});
