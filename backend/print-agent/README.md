# Programa de impressão da loja

Leva as etiquetas do Saiko à impressora Gprinter GP-1625T. A API fica na internet e não alcança a rede da loja; por isso este programa roda em um computador de lá, pergunta à API se há etiquetas e as envia à impressora, por USB ou pela rede. Não é preciso abrir portas no roteador.

## Preparar a impressora

**Por USB (o caso da loja):** não há o que preparar se o computador já imprime nela, por exemplo pelo NiceLabel. Anote o nome dela em **Configurações > Bluetooth e dispositivos > Impressoras e scanners**.

**Pela rede:**

1. Desligue a impressora e ligue-a ao roteador da loja com um cabo de rede.
2. Ligue-a segurando o botão **FEED** até começar a imprimir. O autoteste mostra o IP.
3. No roteador, reserve esse IP para a impressora, para ele não mudar.

## Preparar a API (uma vez)

No Render, cadastre a variável `PRINT_AGENT_TOKEN` com uma chave longa e aleatória. Para gerar uma:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Instalar no computador da loja (Windows)

1. Instale o Node.js 24 (LTS), em <https://nodejs.org>.
2. Copie esta pasta (`print-agent`) para o computador, por exemplo em `C:\saiko\print-agent`.
3. Copie `.env.example` para `.env` e preencha o endereço da API, a chave e o nome da impressora (ou o IP, se ela estiver na rede).
4. Abra `testar.bat`. Deve sair uma fileira com a borda das três etiquetas. Este teste não depende da API.
5. Abra `iniciar.bat` e deixe a janela aberta. Ela mostra "Conectado ao Saiko".
6. Para abrir sozinho com o Windows: tecle `Win + R`, digite `shell:startup` e coloque ali um atalho para `iniciar.bat`.

Use o programa em um único computador e não publique o arquivo `.env`.

## Se não imprimir

| Mensagem no app                        | O que verificar                                                                                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "não está conectado"                   | Se a janela do `iniciar.bat` está aberta e se o computador tem internet.                                                                                    |
| "não conseguiu falar com a impressora" | Se a impressora está ligada. Por USB, se o nome no `.env` é igual ao do Windows: a mensagem lista os nomes instalados. Pela rede, se o IP é o do autoteste. |
| "não confirmou"                        | Se as etiquetas saíram, antes de tentar de novo.                                                                                                            |

A impressora não avisa quando acaba o papel ou o ribbon: confira as etiquetas antes de concluir o pedido.

As posições dos textos ficam na API (`backend/src/lib/labelTspl.ts`), então um ajuste não exige mexer neste computador.
