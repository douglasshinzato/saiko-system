# Envia comandos direto a uma impressora instalada no Windows, sem passar pelo desenho do driver.
# Chamado pelo agent.mts, que manda os comandos pela entrada e traduz o codigo de saida:
#   0 = entregue; 2 = impressora nao encontrada (lista as instaladas); 3 = nao recebeu a tempo (diz a situacao)
# Sem acentos neste arquivo: o PowerShell do Windows nao o le como UTF-8.
param([Parameter(Mandatory = $true)][string]$Name)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class RawPrinter
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DocInfo { public string Name; public string Output; public string DataType; }

    [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool OpenPrinterW(string name, out IntPtr printer, IntPtr defaults);
    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool ClosePrinter(IntPtr printer);
    [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern int StartDocPrinterW(IntPtr printer, int level, ref DocInfo info);
    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool EndDocPrinter(IntPtr printer);
    [DllImport("winspool.drv", SetLastError = true)]
    private static extern bool WritePrinter(IntPtr printer, byte[] data, int count, out int written);

    public static int Send(string name, byte[] data)
    {
        IntPtr printer;
        if (!OpenPrinterW(name, out printer, IntPtr.Zero)) throw new Win32Exception();
        try
        {
            DocInfo info = new DocInfo { Name = "Etiquetas Saiko", DataType = "RAW" };
            int job = StartDocPrinterW(printer, 1, ref info);
            if (job == 0) throw new Win32Exception();
            int written;
            bool ok = WritePrinter(printer, data, data.Length, out written) && written == data.Length;
            int error = Marshal.GetLastWin32Error();
            EndDocPrinter(printer);
            if (!ok) throw new Win32Exception(error);
            return job;
        }
        finally { ClosePrinter(printer); }
    }
}
'@

$installed = @(Get-Printer | ForEach-Object { $_.Name })
if ($installed -notcontains $Name) {
    [Console]::Out.Write($installed -join ', ')
    exit 2
}

$data = [System.Text.Encoding]::ASCII.GetBytes([Console]::In.ReadToEnd())
$job = [RawPrinter]::Send($Name, $data)

# O trabalho some da fila do Windows quando a impressora o recebe. Se ela estiver desligada, ele
# ficaria guardado e sairia mais tarde, sem ninguem esperar: nesse caso, e retirado da fila.
$deadline = (Get-Date).AddSeconds(8)
while ($true) {
    $queued = Get-PrintJob -PrinterName $Name -ID $job -ErrorAction SilentlyContinue
    if (-not $queued) { exit 0 }
    $status = "$($queued.JobStatus)"
    if ($status -match 'Printed|Complete') { exit 0 }
    if ((Get-Date) -gt $deadline) { break }
    Start-Sleep -Milliseconds 250
}
# Imprimindo sem erro: os comandos ja estao a caminho, e cancelar cortaria as etiquetas
if ($status -match 'Printing' -and $status -notmatch 'Error|Offline|PaperOut|Blocked|UserIntervention') {
    exit 0
}
Remove-PrintJob -PrinterName $Name -ID $job -ErrorAction SilentlyContinue
[Console]::Out.Write($status)
exit 3
