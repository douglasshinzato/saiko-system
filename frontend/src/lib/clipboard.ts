import { toast } from 'sonner'

export async function copyText(label: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`${label} copiado: ${text}`)
  } catch {
    toast.error('Não foi possível copiar.')
  }
}
