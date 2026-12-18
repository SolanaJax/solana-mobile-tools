import { forEachPage, groupLoader, isUnknownField, rpcCall } from './rpc.js'
import { isAddress, isLive, quantity, TOKEN_2022_PROGRAM } from './tokens.js'

const SGT_MINT_SIZE = 450
const SGT_GROUP_OFFSET = 410
const ACCOUNTS_PER_PAGE = 10_000
const ASSETS_PER_BATCH = 1000

const mintLoader = (url, token) => {
  let field = 'mint'

  const request = (position) => rpcCall(url, 'getTokenAccounts', {
    [field]: token.address,
    ...position
  })

  return async (position) => {
    try {
      return await request(position)
    } catch (error) {
      if (field !== 'mint' || !isUnknownField(error)) throw error

      field = 'mintAddress'

      return request(position)
    }
  }
}

const addAsset = (asset, add) => {
  if (isLive(asset)) add(asset.ownership.owner, 1)
}

const addAccount = (account, add) => add(account.owner, quantity(account.amount))

const sgtMints = async (url, token, onProgress) => {
  const mints = []
  let paginationKey

  do {
    const result = await rpcCall(url, 'getProgramAccountsV2', [
      TOKEN_2022_PROGRAM,
      {
        encoding: 'base64',
        dataSlice: { offset: 0, length: 0 },
        filters: [
          { dataSize: SGT_MINT_SIZE },
          { memcmp: { offset: SGT_GROUP_OFFSET, bytes: token.address } }
        ],
        limit: ACCOUNTS_PER_PAGE,
        ...(paginationKey && { paginationKey })
      }
    ])

    mints.push(...result.accounts.map((account) => account.pubkey))
    paginationKey = result.paginationKey
    onProgress?.(mints.length)
  } while (paginationKey)

  return mints
}

const sgtOwners = async (url, token, add, onProgress) => {
  const mints = await sgtMints(url, token, onProgress)

  for (let start = 0; start < mints.length; start += ASSETS_PER_BATCH) {
    const ids = mints.slice(start, start + ASSETS_PER_BATCH)
    const assets = await rpcCall(url, 'getAssetBatch', { ids })

    assets.filter(Boolean).forEach((asset) => addAsset(asset, add))
  }

  return mints.length
}

const pagedSource = (loader, collect) => (url, token, add, onProgress) => {
  const visit = (rows) => rows.forEach((row) => collect(row, add))

  return forEachPage(loader(url, token), visit, onProgress)
}

const SOURCES = {
  sgt: sgtOwners,
  collection: pagedSource(groupLoader, addAsset),
  mint: pagedSource(mintLoader, addAccount)
}

const byCountThenOwner = (a, b) => b.count - a.count || a.owner.localeCompare(b.owner)

export const findDupes = async (url, token, onProgress) => {
  const counts = new Map()
  let total = 0

  const add = (owner, amount) => {
    if (!amount) return
    if (!isAddress(owner)) throw new Error('Invalid owner address from RPC.')

    counts.set(owner, (counts.get(owner) || 0) + amount)
    total += amount
  }

  const fetched = await SOURCES[token.kind](url, token, add, onProgress)
  const missingGroup = !fetched && token.kind !== 'mint'

  if (missingGroup) {
    const hint = 'Check the address is a collection.'

    throw new Error(`No ${ token.name } tokens found. ${ hint }`)
  }

  const dupes = []

  for (const [owner, count] of counts) {
    if (count > 1) dupes.push({ owner, count })
  }

  dupes.sort(byCountThenOwner)

  return { total, holders: counts.size, dupes }
}
