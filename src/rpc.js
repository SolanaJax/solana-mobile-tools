const MAX_RETRIES = 5
const PAGE_SIZE = 1000
const TIMEOUT_MS = 30_000
const HELIUS_URL = 'https://mainnet.helius-rpc.com/'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const isBusy = (status) => status === 429 || status >= 500

export const heliusUrl = (key) => `${ HELIUS_URL }?api-key=${ encodeURIComponent(key) }`

export const isUnknownField = (error) => /unknown field/i.test(error.message)

export const isMissingDas = (message) => /method not found|not supported|-32601/i.test(message)

export const rpcCall = async (url, method, params, attempt = 0) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params }),
    credentials: 'omit',
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })

  const retry = isBusy(res.status) && attempt < MAX_RETRIES

  if (retry) {
    await sleep(500 * 2 ** attempt)

    return rpcCall(url, method, params, attempt + 1)
  }

  if (!res.ok) throw new Error(`${ method } failed with HTTP ${ res.status }`)

  const { result, error } = await res.json()

  if (error?.code === -32601) throw new Error('Method not found')
  if (error) throw new Error(error.message || `${ method } failed`)
  if (result == null) throw new Error(`Missing ${ method } result`)

  return result
}

export const getGroup = (url, address, params) => rpcCall(url, 'getAssetsByGroup', {
  groupKey: 'collection',
  groupValue: address,
  ...params
})

export const groupLoader = (url, token) => (position) => getGroup(url, token.address, {
  sortBy: { sortBy: 'created', sortDirection: 'asc' },
  ...position
})

export const forEachPage = async (load, visit, onProgress) => {
  const seen = new Set()
  let fetched = 0
  let page = 1
  let cursor

  while (true) {
    const position = cursor ? { cursor } : { page }
    const result = await load({ limit: PAGE_SIZE, ...position })
    const rows = result.items ?? result.token_accounts

    if (!Array.isArray(rows)) throw new Error('Missing RPC page data.')
    if (!rows.length) return fetched

    const first = rows[0].id ?? rows[0].address
    const repeated = seen.has(first) || (cursor && result.cursor === cursor)

    if (repeated) throw new Error('The RPC returned a repeated page.')

    if (first) seen.add(first)
    visit(rows)

    fetched += rows.length
    onProgress?.(fetched)

    const done = !result.cursor && (cursor || rows.length < (result.limit || PAGE_SIZE))

    if (done) return fetched

    cursor = result.cursor
    page += 1
  }
}
