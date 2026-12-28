# Teste do CI: imprime pelo programa da loja em impressoras virtuais do Windows
$ErrorActionPreference = 'Stop'
$file = Join-Path $env:TEMP 'etiquetas.prn'

Add-PrinterDriver -Name 'Generic / Text Only'
Add-PrinterPort -Name $file
Add-Printer -Name 'Etiquetas Teste' -DriverName 'Generic / Text Only' -PortName $file
# Porta de rede sem ninguem do outro lado, como uma impressora desligada
Add-PrinterPort -Name 'desligada' -PrinterHostAddress '192.0.2.1'
Add-Printer -Name 'Desligada' -DriverName 'Generic / Text Only' -PortName 'desligada'

function Invoke-Agent($printer) {
    $env:PRINTER_NAME = $printer
    $output = (cmd /c "node print-agent/agent.mts --teste 2>&1") -join "`n"
    Write-Host "[$printer] saida $LASTEXITCODE`n$output"
    return @{ Code = $LASTEXITCODE; Output = $output }
}
function Assert($condition, $message) { if (-not $condition) { throw "Falhou: $message" } }

$sent = Invoke-Agent 'Etiquetas Teste'
if ($sent.Code -ne 0) {
    Get-Printer | Format-Table Name, PortName, DriverName, PrinterStatus | Out-String | Write-Host
    Get-PrintJob -PrinterName 'Etiquetas Teste' | Format-List * | Out-String | Write-Host
    Write-Host "Arquivo: $file existe: $(Test-Path $file)"
    Get-WinEvent -LogName 'Microsoft-Windows-PrintService/Admin' -MaxEvents 10 -ErrorAction SilentlyContinue | Format-List TimeCreated, Id, Message | Out-String | Write-Host
}
Assert ($sent.Code -eq 0) 'imprime na impressora instalada'
$data = [IO.File]::ReadAllText($file)
Assert ($data.StartsWith("SIZE 104 mm,23 mm`r`n")) 'os comandos chegam sem alteracao'
Assert ($data.EndsWith("PRINT 1,1`r`n")) 'os comandos chegam inteiros'

$missing = Invoke-Agent 'Nao Existe'
Assert ($missing.Code -eq 1) 'recusa uma impressora que nao existe'
Assert ($missing.Output.Contains('Etiquetas Teste')) 'lista as impressoras instaladas'

$off = Invoke-Agent 'Desligada'
Write-Host (Get-PrintJob -PrinterName 'Desligada' | Out-String)
Assert ($off.Code -eq 1) 'avisa que a impressora nao recebeu'
Assert (-not (Get-PrintJob -PrinterName 'Desligada' | Where-Object { "$($_.JobStatus)" -notmatch 'Delet' })) 'nao deixa o trabalho na fila'
Write-Host 'Tudo certo.'
exit 0
