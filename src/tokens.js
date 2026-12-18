export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

export const TOKENS = [
  {
    id: 'seeker',
    name: 'Seeker Genesis',
    kind: 'sgt',
    address: 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te',
    image: 'media/seeker-genesis.png',
    dupes: true
  },
  {
    id: 'saga',
    name: 'Saga Genesis',
    kind: 'collection',
    address: '46pcSL5gmjBrPqGKFaLbbCmR6iVuLJbnQy13hAe7s6CC',
    image: 'media/genesis.png',
    dupes: true
  },
  {
    id: 'chapter2',
    name: 'Chapter 2 preorder',
    kind: 'mint',
    address: '2DMMamkkxQ6zDMBtkFp8KH7FoWzBMBA1CGTYwom4QH6Z',
    image: 'media/chapter2.jpg',
    dupes: true
  },
  {
    id: 'diamond',
    name: 'Chapter 2 Diamond',
    kind: 'collection',
    address: 'DN2eswVVvF3r3gKTPwyXic6QgRcYaMBa52j3FqQswqYd',
    image: 'media/diamond.jpg'
  },
  {
    id: 'emerald',
    name: 'Chapter 2 Emerald',
    kind: 'collection',
    address: '7MMBHN5nXK1pEgK3AzaMTcSiDrXdb5AFfcQ6JGGdUGcp',
    image: 'media/emerald.jpg'
  },
  {
    id: 'tanzanite',
    name: 'Chapter 2 Tanzanite',
    kind: 'collection',
    address: '6SfWQ7bN8JkWbqxAsdnB9N24wSNshdMjGvmArFptQScC',
    image: 'media/tanzanite.jpg'
  }
]

export const tokenById = (id) => TOKENS.find((token) => token.id === id)

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export const isAddress = (value) => {
  const validLength = typeof value === 'string' && value.length >= 32 && value.length <= 44

  if (!validLength) return false

  const digits = value.replace(/^1+/, '')
  const leadingZeros = value.length - digits.length
  let number = 0n

  for (const char of digits) {
    const digit = BASE58.indexOf(char)

    if (digit < 0) return false

    number = number * 58n + BigInt(digit)
  }

  const bytes = number ? Math.ceil(number.toString(16).length / 2) : 0

  return leadingZeros + bytes === 32
}

export const quantity = (value) => {
  const count = typeof value === 'string' && /^\d+$/.test(value)
    ? Number(value)
    : value

  const valid = Number.isSafeInteger(count) && count >= 0

  if (!valid) throw new Error('Invalid token count from RPC.')

  return count
}

export const extensionOf = (account, name) => {
  const extensions = account?.data.parsed?.info?.extensions || []
  const matches = (entry) => entry.extension === name

  return extensions.find(matches)?.state
}

export const isLive = (asset) => !asset.burnt
