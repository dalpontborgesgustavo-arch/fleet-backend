#Requires -Version 4.0
#Requires -RunAsAdministrator
$ErrorActionPreference='Stop'
if ($env:COMPUTERNAME -ine 'SERVER-TW') { throw 'Atualizacao exclusiva da SERVER-TW.' }
$dir=Join-Path $env:ProgramFiles 'JR Dashboard Loja'
function HashTexto([string]$path) {
    $sha=[Security.Cryptography.SHA256]::Create()
    try {
        $txt=[IO.File]::ReadAllText($path).Replace([string][char]13+[char]10,[string][char]10)
        return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($txt))).Replace('-','')
    } finally { $sha.Dispose() }
}
$old='918B14549A82F7E71BACF2B58507647C3DD8A01433EBC70DE08DC4D27DD0D6DF'
$expected=@{ 'exportar.py'='365CC4005059B76F2BECC2313CF6A3B9FC8C36F1C6129CA53C239CF43B9B9F1C'; 'conferencia_giv.py'='FCD15785814AED8A6F1630979F96DECB516BAB1098A59357CCA8EB7A2B2EECD3' }
foreach($name in $expected.Keys) {
    if ((HashTexto (Join-Path $PSScriptRoot $name)) -ne $expected[$name]) { throw "Pacote diferente do validado: $name" }
}
$entry=Join-Path $dir 'exportar.py'
$before=HashTexto $entry
if ($before -ne $old -and $before -ne $expected['exportar.py']) { throw 'Exportador da loja tem outra versao. Nada foi substituido.' }
$helper=Join-Path $dir 'conferencia_giv.py'
if ((Test-Path -LiteralPath $helper) -and (HashTexto $helper) -ne $expected['conferencia_giv.py']) {throw 'O modulo de conferencia foi alterado. Nada foi substituido.'}
if ((Get-ScheduledTask -TaskName 'JR - Atualizar Dashboard Loja').State -eq 'Running') {throw 'Carga em andamento: aguarde terminar.'}
foreach($name in @('conferencia_giv.py','exportar.py')) {
    $target=Join-Path $dir $name
    if ((Test-Path -LiteralPath $target) -and (HashTexto $target) -eq $expected[$name]) {continue}
    $stage=Join-Path $dir ([guid]::NewGuid().ToString()+'.tmp')
    [IO.File]::Copy((Join-Path $PSScriptRoot $name),$stage)
    if (Test-Path -LiteralPath $target) {
        [IO.File]::Replace($stage,$target,($target+'.antes-conferencia-'+[guid]::NewGuid().ToString()+'.bak'))
    } else { [IO.File]::Move($stage,$target) }
    if ((HashTexto $target) -ne $expected[$name]) {throw 'Falha ao confirmar o arquivo instalado.'}
}
Write-Host 'Atualizacao conferida. A proxima carga usara o novo relatorio. Agenda e credenciais preservadas.'
