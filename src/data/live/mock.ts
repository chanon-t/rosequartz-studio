// Mock audience data for Live Simulation: viewer names, sample comments and a gift
// catalogue. Plain data; edit freely.

export const MOCK_VIEWERS = [
  'Mochi', 'Yuki', 'Ploy', 'Bank', 'Mint', 'Fah', 'Kaimook', 'Pim', 'Tonkla', 'Sora',
  'Lumi', 'Ice', 'Beam', 'Fern', 'Nene', 'Kao', 'Praew', 'Jay', 'Aom', 'Toey',
] as const

/** Comments the generator and quick actions pick from (mixed categories on purpose). */
export const MOCK_COMMENTS = [
  'สวัสดี Airina',
  'หวัดดีค่าา',
  'วันนี้เป็นยังไงบ้าง',
  'Airina สบายดีไหม',
  'ห้องน่ารักมากเลย',
  'ชุดนี้สวยจัง',
  'Airina น่ารักมาก',
  'ชื่ออะไรเหรอ',
  'กินข้าวยัง',
  'วันนี้ไลฟ์ถึงกี่โมง',
  'ชอบเสียงมากเลย',
  'ทำอะไรอยู่เหรอ',
  '555',
  'เย้ มาทันแล้ว',
  'ฝนตกที่บ้านเลย',
  'ฟังเพลงอะไรอยู่',
  'เพิ่งเลิกงานเลย',
  '❤️❤️❤️',
] as const

export const QUICK_COMMENTS = {
  hello: 'สวัสดี Airina',
  question: 'วันนี้เป็นยังไงบ้าง',
  compliment: 'Airina น่ารักมาก',
} as const

export interface MockGift {
  name: string
  /** Coins per gift. */
  value: number
}

export const MOCK_GIFTS: readonly MockGift[] = [
  { name: 'Rose', value: 1 },
  { name: 'Heart', value: 5 },
  { name: 'Bubble Tea', value: 10 },
  { name: 'Donut', value: 30 },
  { name: 'Teddy Bear', value: 99 },
  { name: 'Lavender Bouquet', value: 299 },
]

/** A gift event worth at least this many coins gets the big thank-you. */
export const BIG_GIFT_COINS = 100

export const giftByName = (name: string): MockGift => MOCK_GIFTS.find((g) => g.name === name) ?? MOCK_GIFTS[0]!
