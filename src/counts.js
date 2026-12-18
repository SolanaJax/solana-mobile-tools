import { forEachPage, getGroup, groupLoader, isUnknownField, rpcCall } from './rpc.js'
import { extensionOf, isLive, quantity } from './tokens.js'

const countSgt = async (url, token) => {
  const params = [token.address, { encoding: 'jsonParsed' }]
  const { value } = await rpcCall(url, 'getAccountInfo', params)

  return quantity(extensionOf(value, 'tokenGroup')?.size)
}

const countMint = async (url, token) => {
  const { value } = await rpcCall(url, 'getTokenSupply', [token.address])

  return quantity(value.amount)
}

const countCollection = async (url, token) => {
  try {
    const result = await getGroup(url, token.address, {
      page: 1,
      limit: 1,
      options: { showGrandTotal: true }
    })

    if (result.grand_total != null) return quantity(result.grand_total)
  } catch (error) {
    if (!isUnknownField(error)) throw error
  }

  let total = 0

  await forEachPage(groupLoader(url, token), (assets) => {
    total += assets.filter(isLive).length
  })

  return total
}

const COUNTERS = {
  sgt: countSgt,
  mint: countMint,
  collection: countCollection
}

export const REFRESH_MS = {
  sgt: 60_000,
  mint: 60_000,
  collection: 300_000
}

export const countToken = (url, token) => COUNTERS[token.kind](url, token)
