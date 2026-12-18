import { forEachPage, rpcCall } from './rpc.js'
import {
  extensionOf,
  isAddress,
  isLive,
  quantity,
  TOKEN_2022_PROGRAM,
  TOKENS
} from './tokens.js'

const MINTS_PER_REQUEST = 100
const PARSED = { encoding: 'jsonParsed' }

const walletItem = (address, number) => {
  if (!isAddress(address)) throw new Error('Invalid asset address from RPC.')

  return { address, number }
}

const sgtMemberNumber = (account, group) => {
  if (account?.owner !== TOKEN_2022_PROGRAM) return null

  const member = extensionOf(account, 'tokenGroupMember')
  const pointer = extensionOf(account, 'metadataPointer')
  const isSgt = member?.group === group && pointer?.metadataAddress === group

  return isSgt ? quantity(member.memberNumber) : null
}

const tokenAccounts = async (url, owner, filter) => {
  const { value } = await rpcCall(url, 'getTokenAccountsByOwner', [owner, filter, PARSED])

  return value.map(({ account }) => account.data.parsed.info)
}

const fetchBatch = async (url, batch) => {
  const { value } = await rpcCall(url, 'getMultipleAccounts', [batch, PARSED])

  if (value.length !== batch.length) throw new Error('Incomplete mint data from RPC.')

  return value
}

const fetchMints = async (url, mints) => {
  const requests = []

  for (let start = 0; start < mints.length; start += MINTS_PER_REQUEST) {
    const batch = mints.slice(start, start + MINTS_PER_REQUEST)

    requests.push(fetchBatch(url, batch))
  }

  const results = await Promise.all(requests)

  return results.flat()
}

const isHeld = (info) => Number(info.tokenAmount.amount) > 0
const byNumber = (a, b) => a.number - b.number

const walletSgt = async (url, token, owner) => {
  const infos = await tokenAccounts(url, owner, { programId: TOKEN_2022_PROGRAM })
  const held = infos.filter(isHeld).map((info) => info.mint)
  const mints = [...new Set(held)]
  const accounts = await fetchMints(url, mints)

  const items = []

  accounts.forEach((account, index) => {
    const number = sgtMemberNumber(account, token.address)

    if (number !== null) items.push(walletItem(mints[index], number))
  })

  items.sort(byNumber)

  return { count: items.length, items }
}

const walletMint = async (url, token, owner) => {
  const infos = await tokenAccounts(url, owner, { mint: token.address })
  const count = infos.reduce((sum, info) => sum + quantity(info.tokenAmount.amount), 0)

  return { count, items: [] }
}

const walletCollection = async (url, token, owner) => {
  const items = []
  const load = (position) => rpcCall(url, 'searchAssets', {
    ownerAddress: owner,
    grouping: ['collection', token.address],
    ...position
  })

  await forEachPage(load, (assets) => {
    for (const { id } of assets.filter(isLive)) items.push(walletItem(id))
  })

  return { count: items.length, items }
}

const CHECKERS = {
  sgt: walletSgt,
  mint: walletMint,
  collection: walletCollection
}

const checkToken = async (url, token, owner) => {
  try {
    const result = await CHECKERS[token.kind](url, token, owner)

    return { token, ...result }
  } catch (error) {
    return { token, error: error.message }
  }
}

export const checkWallet = (url, owner) => {
  const checks = TOKENS.map((token) => checkToken(url, token, owner))

  return Promise.all(checks)
}
