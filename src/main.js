import { HELIUS_KEY, SEEKER_DUPES } from '../config.js'
import { isAddress, TOKENS, tokenById } from './tokens.js'
import { countToken, REFRESH_MS } from './counts.js'
import { checkWallet } from './wallet.js'
import { findDupes } from './holders.js'
import { heliusUrl, isMissingDas } from './rpc.js'

const STORAGE_KEY = 'heliusKey'
const MAX_ROWS_SHOWN = 500
const NO_RPC = 'Add a Helius API key in settings at the bottom to load data.'
const CUSTOM = 'custom'

const $ = (selector) => document.querySelector(selector)

const isKey = (value) => /^[\w-]{16,}$/.test(value)

const savedKey = () => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

const saved = savedKey()
const key = saved || HELIUS_KEY
const rpcUrl = key ? heliusUrl(key) : ''

const formatNumber = (value) => value.toLocaleString('en-US')

const friendlyError = (message) => isMissingDas(message)
  ? 'This RPC has no asset lookups (DAS). Check your Helius API key in settings.'
  : message

const el = (tag, { className, text, src } = {}, children = []) => {
  const node = document.createElement(tag)

  if (className) node.className = className
  if (text !== undefined) node.textContent = text

  if (src) {
    node.src = src
    node.alt = ''
  }

  node.append(...children)

  return node
}

const table = (headers, rows) => {
  const cells = headers.map((text) => el('th', { text }))
  const head = el('thead', {}, [el('tr', {}, cells)])

  return el('table', {}, [head, el('tbody', {}, rows)])
}

const download = (name, text, type) => {
  const link = document.createElement('a')

  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const animateCount = (element, from, to) => {
  const started = performance.now()

  const step = (now) => {
    const progress = Math.min(Math.max(now - started, 0) / 1000, 1)

    element.textContent = formatNumber(Math.floor(from + (to - from) * progress))
    if (progress < 1) requestAnimationFrame(step)
  }

  requestAnimationFrame(step)
}

const startCounter = (token) => {
  const count = el('p', { className: 'count', text: '...' })
  let shown = 0

  const update = async () => {
    try {
      const value = await countToken(rpcUrl, token)

      animateCount(count, shown, value)
      shown = value
      count.title = ''
    } catch (error) {
      count.textContent = '?'
      count.title = friendlyError(error.message)
    }

    setTimeout(update, REFRESH_MS[token.kind])
  }

  update()

  return el('article', { className: 'card' }, [
    el('img', { src: token.image }),
    el('h3', { text: token.name }),
    count
  ])
}

const copy = async (button, text) => {
  button.dataset.label ??= button.textContent

  try {
    await navigator.clipboard.writeText(text)
    button.textContent = 'Copied'
  } catch {
    button.textContent = 'Copy failed'
  }

  setTimeout(() => {
    button.textContent = button.dataset.label
  }, 1500)
}

const shortAddress = (address) => `${ address.slice(0, 4) }...${ address.slice(-4) }`

const copyButton = ({ address, number }) => {
  const label = number != null
    ? `#${ number }`
    : shortAddress(address)

  const button = el('button', { className: 'chip', text: label })

  button.type = 'button'
  button.title = `Copy ${ address }`
  button.addEventListener('click', () => copy(button, address))

  return button
}

const tokenCell = (token) => {
  const label = el('div', { className: 'token-cell' }, [
    el('img', { src: token.image }),
    el('span', { text: token.name })
  ])

  return el('td', {}, [label])
}

const itemsCell = (items) => el('td', {}, [
  el('div', { className: 'chips' }, items.map(copyButton))
])

const walletRow = ({ token, count, items, error }) => {
  const cells = error
    ? [el('td', { className: 'error', text: friendlyError(error) }), el('td')]
    : [el('td', { text: formatNumber(count) }), itemsCell(items)]

  return el('tr', {}, [tokenCell(token), ...cells])
}

const bindCheck = (name, read, run) => {
  const form = $(`#${ name }-form`)
  const status = $(`#${ name }-status`)
  const result = $(`#${ name }-result`)
  const actions = $(`#${ name }-actions`)

  const clear = () => {
    result.replaceChildren()
    status.textContent = ''
    if (actions) actions.hidden = true
  }

  const submit = async (event) => {
    event.preventDefault()
    clear()

    const input = read()
    const ready = rpcUrl && isAddress(input.address)

    if (!ready) {
      status.textContent = rpcUrl ? 'That is not a Solana address.' : NO_RPC
      return
    }

    status.textContent = 'Checking...'
    for (const control of form.elements) control.disabled = true

    try {
      await run(input, status, result)
    } catch (error) {
      status.textContent = friendlyError(error.message)
    } finally {
      for (const control of form.elements) control.disabled = false
    }
  }

  form.addEventListener('input', clear)
  form.addEventListener('submit', submit)
}

const readWallet = () => ({ address: $('#wallet').value.trim() })

const showWallet = async ({ address }, status, result) => {
  const rows = await checkWallet(rpcUrl, address)
  const headers = ['Token', 'Held', 'Tokens (click to copy address)']

  status.textContent = ''
  result.append(table(headers, rows.map(walletRow)))
}

const dupeRow = ({ owner, count }) => el('tr', {}, [
  el('td', { className: 'address', text: owner }),
  el('td', { text: formatNumber(count) })
])

const dupeSummary = (token, { total, holders, dupes }) => {
  const more = dupes.length > MAX_ROWS_SHOWN
    ? ` Showing the first ${ MAX_ROWS_SHOWN }, download for all.`
    : ''

  const tokens = `${ formatNumber(total) } ${ token.name } tokens`
  const spread = `${ tokens } across ${ formatNumber(holders) } wallets.`
  const found = dupes.length === 1
    ? '1 wallet holds more than one.'
    : `${ formatNumber(dupes.length) } wallets hold more than one.`

  return `${ spread } ${ found }${ more }`
}

const showDupes = async (token, status, result) => {
  const progress = (fetched) => {
    status.textContent = `Fetched ${ formatNumber(fetched) } tokens...`
  }

  const report = await findDupes(rpcUrl, token, progress)
  const { dupes } = report

  status.textContent = dupeSummary(token, report)
  if (!dupes.length) return

  const shown = dupes.slice(0, MAX_ROWS_SHOWN)
  const name = `${ token.id }-dupes`
  const button = $('#copy-dupes')

  result.append(table(['Wallet', 'Count'], shown.map(dupeRow)))
  $('#dupes-actions').hidden = false
  button.onclick = () => copy(button, dupes.map(({ owner }) => owner).join('\n'))

  $('#csv-dupes').onclick = () => {
    const lines = dupes.map(({ owner, count }) => `${ owner },${ count }`)

    download(`${ name }.csv`, ['wallet,count', ...lines].join('\n'), 'text/csv')
  }

  $('#json-dupes').onclick = () => {
    download(`${ name }.json`, JSON.stringify(dupes, null, 2), 'application/json')
  }
}

const customCollection = (address) => ({
  id: address.slice(0, 8),
  name: 'collection',
  kind: 'collection',
  address
})

const pickedToken = () => {
  const id = $('#dupe-token').value

  return id === CUSTOM
    ? customCollection($('#dupe-address').value.trim())
    : tokenById(id)
}

const onDupeTokenChange = () => {
  $('#dupe-address').hidden = $('#dupe-token').value !== CUSTOM
}

const startCounters = () => {
  if (!rpcUrl) {
    $('#settings').open = true
    $('#key-current').textContent = 'No Helius API key set yet.'
    $('#counts').append(el('p', { className: 'status', text: NO_RPC }))
    return
  }

  const source = saved
    ? `your saved key, ending ${ saved.slice(-4) }`
    : 'the site key'

  $('#key-current').textContent = `Using ${ source }.`
  $('#counts').append(...TOKENS.map(startCounter))
}

const saveKey = (value) => {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, value)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    $('#key-current').textContent = 'Allow browser storage to change the key.'
    return
  }

  location.reload()
}

const onKeySubmit = (event) => {
  event.preventDefault()

  const value = $('#key').value.trim()

  if (!isKey(value)) {
    $('#key-current').textContent = 'That does not look like a Helius API key.'
    return
  }

  saveKey(value)
}

const isSeekerOff = (token) => token.kind === 'sgt' && !SEEKER_DUPES
const supportsDupes = (token) => token.dupes && !isSeekerOff(token)
const option = (value, text) => Object.assign(el('option', { text }), { value })

$('#dupe-token').append(
  ...TOKENS
    .filter(supportsDupes)
    .map((token) => option(token.id, token.name)),
  option(CUSTOM, 'Other collection')
)

$('#dupe-token').addEventListener('change', onDupeTokenChange)
$('#key-form').addEventListener('submit', onKeySubmit)
$('#key-reset').addEventListener('click', () => saveKey(null))

bindCheck('wallet', readWallet, showWallet)
bindCheck('dupes', pickedToken, showDupes)
onDupeTokenChange()
startCounters()
