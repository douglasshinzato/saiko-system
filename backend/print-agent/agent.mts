// Programa que fica aberto no computador da loja e leva as etiquetas do Saiko à impressora.
// Não tem dependências: basta o Node.js e o arquivo .env desta pasta (veja o README.md).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'

const PRINTER_TIMEOUT_MS = 5_000
const USB_TIMEOUT_MS = 16_000 // abaixo dos 20 s que a API espera pelo resultado
const API_TIMEOUT_MS = 60_000 // maior que a espera da API, para ela poder acordar
const RETRY_MS = 5_000

const envFile = join(import.meta.dirname, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

function setting(name: string) {
  const value = process.env[name]?.trim()
  if (value) return value
  console.error(`Falta ${name} no arquivo ${envFile}`)
  process.exit(1)
}

const log = (message: string) => console.log(`${new Date().toLocaleString('pt-BR')}  ${message}`)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
// O fetch guarda o motivo da falha em `cause`
function reason(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  if (error.cause) return reason(error.cause)
  return (error as NodeJS.ErrnoException).code ?? error.message
}

// Pela rede, se houver PRINTER_HOST; senão, pela impressora instalada no Windows (USB)
const printerHost = process.env.PRINTER_HOST?.trim()
const printerPort = Number(process.env.PRINTER_PORT || 9100)
const printerName = printerHost ? '' : setting('PRINTER_NAME')

const sendToPrinter = (tspl: string) =>
  printerHost ? sendToNetwork(printerHost, tspl) : sendToWindows(tspl)

function sendToWindows(tspl: string) {
  return new Promise<void>((resolve, reject) => {
    const script = join(import.meta.dirname, 'print-usb.ps1')
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Name', printerName],
      { timeout: USB_TIMEOUT_MS, windowsHide: true },
    )
    let output = ''
    let errors = ''
    child.stdout.setEncoding('utf8').on('data', (text) => (output += text))
    child.stderr.setEncoding('utf8').on('data', (text) => (errors += text))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) return resolve()
      if (code === 2) {
        return reject(new Error(`"${printerName}" não está instalada; há: ${output || 'nenhuma'}`))
      }
      if (code === 3) {
        return reject(
          new Error(`ela não confirmou; veja se está ligada e se as etiquetas saíram [${output}]`),
        )
      }
      if (errors) console.error(errors)
      reject(new Error(code === null ? 'o Windows não respondeu' : 'erro do Windows'))
    })
    child.stdin.on('error', () => {}) // o programa saiu antes de ler; o código de saída diz por quê
    child.stdin.end(tspl)
  })
}

function sendToNetwork(host: string, tspl: string) {
  return new Promise<void>((resolve, reject) => {
    const socket = connect(printerPort, host)
    socket.setTimeout(PRINTER_TIMEOUT_MS, () => socket.destroy(new Error('não respondeu')))
    socket.on('error', reject)
    socket.on('finish', resolve) // tudo foi entregue à rede
    socket.end(tspl, 'latin1')
  })
}

// Uma fileira com a borda das três etiquetas, para conferir a conexão e o alinhamento
function testRow() {
  const labels = [0, 1, 2].flatMap((column) => {
    const left = 8 + column * 272
    return [
      `BOX ${left + 4},4,${left + 268},180,2`,
      `TEXT ${left + 40},50,"3",0,1,1,"SAIKO"`,
      `TEXT ${left + 40},90,"2",0,1,1,"TESTE ${column + 1}"`,
    ]
  })
  const setup = ['SIZE 104 mm,23 mm', 'GAP 3 mm,0 mm', 'SPEED 2', 'DENSITY 4', 'DIRECTION 1']
  return [...setup, 'REFERENCE 0,0', 'CLS', ...labels, 'PRINT 1,1', ''].join('\r\n')
}

async function run() {
  const apiUrl = setting('API_URL').replace(/\/+$/, '')
  const authorization = `Bearer ${setting('PRINT_AGENT_TOKEN')}`

  const request = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${apiUrl}/print-agent${path}`, {
      ...init,
      headers: { authorization, ...init.headers },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    })
    if (response.status === 401) throw new Error('a API recusou o PRINT_AGENT_TOKEN')
    if (!response.ok) throw new Error(`a API respondeu ${response.status}`)
    return response
  }

  let connected = false
  while (true) {
    try {
      const response = await request(`/jobs/next?wait=${connected}`)
      if (!connected) log('Conectado ao Saiko. Deixe esta janela aberta.')
      connected = true
      if (response.status === 204) continue

      const job = (await response.json()) as { id: string; tspl: string }
      let error: string | null = null
      try {
        await sendToPrinter(job.tspl)
        log('Etiquetas enviadas para a impressora.')
      } catch (cause) {
        error =
          `O computador da loja não conseguiu falar com a impressora (${reason(cause)}).`.slice(
            0,
            500, // limite da API
          )
        log(error)
      }
      await request(`/jobs/${job.id}/result`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error }),
      })
    } catch (cause) {
      connected = false
      log(`Sem conexão com o Saiko: ${reason(cause)}. Tentando de novo...`)
      await wait(RETRY_MS)
    }
  }
}

if (process.argv.includes('--teste')) {
  await sendToPrinter(testRow()).then(
    () => log('Teste enviado: deve sair uma fileira com três etiquetas.'),
    (error) => {
      log(`Não foi possível falar com a impressora: ${reason(error)}`)
      process.exitCode = 1
    },
  )
} else {
  await run()
}
