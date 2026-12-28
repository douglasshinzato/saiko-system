import { type Browser, type Page, expect, test } from '@playwright/test'

// Nomes e códigos novos a cada execução, porque o banco não é esvaziado
const id = Date.now().toString()
const product = `Chinu ${id}`
const skuName = `${product} #7`
const username = `joao-${id}`

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function login(browser: Browser, user: string, password: string, options = {}) {
  const page = await (await browser.newContext(options)).newPage()
  await page.goto('/')
  await page.getByLabel('Usuário').fill(user)
  await page.getByLabel('Senha').fill(password)
  await button(page, 'Entrar').click()
  await expect(page.getByRole('heading', { name: 'Scanner de Produtos' })).toBeVisible()
  return page
}

async function lookup(page: Page) {
  await page.goto('/scanner')
  await page.getByPlaceholder('Ou digite o código de barras…').fill(id)
  await page.keyboard.press('Enter')
  await expect(page.getByText(skuName)).toBeVisible()
}

test('do cadastro do produto ao pedido de etiqueta concluído', async ({ browser }) => {
  const admin = await login(browser, 'admin', 'admin123') // conta criada pelo seed

  await test.step('o administrador cadastra a conta do colaborador', async () => {
    await admin.goto('/admin/users')
    await button(admin, 'Novo Usuário').click()
    await admin.getByLabel('Nome', { exact: true }).fill('João')
    await admin.getByLabel('Usuário (para entrar)').fill(username)
    await admin.getByLabel('Senha inicial').fill('senha123')
    await button(admin, 'Salvar').click()
    await expect(admin.getByRole('dialog')).toBeHidden()
  })

  await test.step('o administrador cadastra o produto, o SKU e o código de barras', async () => {
    await admin.goto('/admin/products')
    await button(admin, 'Novo Produto').click()
    await admin.getByLabel('Marca').fill('Marine')
    await admin.getByLabel('Nome', { exact: true }).fill(product)
    await admin.getByRole('combobox', { name: 'Categoria' }).click()
    await admin.getByRole('option', { name: 'Nova categoria…' }).click()
    await admin.getByLabel('Nome da nova categoria').fill('Anzol')
    await button(admin, 'Salvar').click()

    await admin.getByRole('link', { name: product }).click()
    await button(admin, 'Novo SKU').click()
    await admin.getByLabel('Descrição').fill('#7')
    await admin.getByLabel('Preço (R$)').fill('100,00')
    await button(admin, 'Salvar').click()

    await admin.getByRole('button', { name: /^Ações de/ }).click()
    await admin.getByRole('menuitem', { name: 'Códigos de barras' }).click()
    await button(admin, 'Novo Código').click()
    await admin.getByRole('textbox', { name: 'Código de Barras' }).fill(id)
    await button(admin, 'Adicionar').click()
    await expect(admin.getByRole('cell', { name: id, exact: true })).toBeVisible()
  })

  // O colaborador usa o celular
  const employee = await login(browser, username, 'senha123', {
    viewport: { width: 390, height: 844 },
  })

  await test.step('o colaborador consulta o preço e pede a etiqueta com reajuste', async () => {
    await lookup(employee)
    await expect(employee.getByText('R$ 100,00')).toBeVisible()
    await button(employee, 'Pedir etiqueta').click()
    await employee.getByRole('textbox', { name: 'Etiquetas' }).fill('3')
    await employee.getByRole('combobox', { name: 'Precisa de reajuste?' }).click()
    await employee.getByRole('option', { name: 'Sim, aumentar 20%' }).click()
    await button(employee, 'Enviar pedido').click()
    await expect(employee.getByText('Pedido enviado!')).toBeVisible()
  })

  await test.step('o administrador conclui o pedido', async () => {
    await admin.goto(`/label-orders?search=${id}`)
    await expect(admin.getByRole('row', { name: skuName })).toBeVisible()
    await button(admin, 'Concluir').click()
    await expect(admin.getByRole('dialog').getByText('R$ 150,00')).toBeVisible() // 120 em 6x
    await button(admin, 'Marcar como concluído').click()
    await expect(admin.getByText('Pedido concluído!')).toBeVisible()
  })

  await test.step('o colaborador vê o pedido concluído e o preço novo', async () => {
    await employee.goto('/label-orders')
    await expect(employee.getByText('Concluído', { exact: true })).toBeVisible()
    await lookup(employee)
    await expect(employee.getByText('R$ 120,00')).toBeVisible()
  })
})
