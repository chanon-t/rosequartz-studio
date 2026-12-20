// Sample Thai mock speech for Live Simulation. Airina always refers to herself by name.
// Placeholders: {name} viewer(s) · {gift} gift name · {count} quantity or likes.
// A line can be paired with uploaded audio only when its text has no placeholders, so the
// subtitle always matches what is actually heard.
import type { SpeechCategory } from '../../live/speech.ts'

export const SAMPLE_LINES: Record<SpeechCategory, string[]> = {
  join: [
    'สวัสดีค่ะ {name} ยินดีต้อนรับเข้าห้องของ Airina นะคะ',
    '{name} มาแล้ว สวัสดีค่ะ นั่งพักกับ Airina ก่อนนะคะ',
    'ยินดีต้อนรับค่ะ {name} คืนนี้ Airina อยู่ห้องลาเวนเดอร์เหมือนเดิมเลย',
    'สวัสดีค่ะทุกคน ยินดีต้อนรับเข้าไลฟ์ของ Airina นะคะ',
  ],
  follow: [
    'ขอบคุณ {name} ที่กดติดตาม Airina นะคะ ดีใจมากเลย',
    'ว้าว {name} กดติดตามแล้ว ขอบคุณมากค่ะ',
    'ขอบคุณที่กดติดตาม Airina นะคะ',
  ],
  gift: [
    'ขอบคุณ {name} สำหรับ {gift} {count} ชิ้นนะคะ',
    '{name} ส่ง {gift} มาให้ Airina ด้วย ขอบคุณมากค่ะ',
    'ขอบคุณสำหรับของขวัญนะคะ Airina ดีใจมากเลย',
  ],
  giftBig: [
    'โอ้โห {name} ส่ง {gift} มาให้ Airina เลยเหรอคะ ขอบคุณจากใจเลยนะคะ',
    'ขอบคุณมาก ๆ เลยค่ะ {name} Airina จะตั้งใจไลฟ์ให้สนุกที่สุดเลย',
  ],
  likes: [
    'หัวใจเต็มห้องเลย ขอบคุณทุกคนที่กดไลก์ให้ Airina นะคะ',
    'ครบ {count} ไลก์แล้ว ขอบคุณทุกคนนะคะ Airina อบอุ่นใจมากเลย',
  ],
  hello: [
    'สวัสดีค่ะ {name} วันนี้เป็นยังไงบ้างคะ',
    'สวัสดีค่ะ {name} Airina ดีใจที่ได้เจอนะคะ',
  ],
  wellbeing: [
    'Airina สบายดีค่ะ ขอบคุณที่ถามนะคะ {name}',
    'วันนี้ Airina สดใสมากเลยค่ะ แล้ว {name} ล่ะคะ',
  ],
  name: [
    'Airina ค่ะ ฝากตัวด้วยนะคะ {name}',
  ],
  compliment: [
    'เขินเลยค่ะ ขอบคุณนะคะ {name}',
    'ขอบคุณค่ะ {name} Airina ดีใจมากเลย',
  ],
  question: [
    'คำถามน่าสนใจมากเลยค่ะ {name} ขอ Airina คิดแป๊บนึงนะคะ',
    'อืม Airina ว่าเรื่องนี้น่าคุยมากเลยค่ะ {name}',
  ],
  chat: [
    'ขอบคุณที่มาคุยกับ Airina นะคะ {name}',
    'จริงด้วยค่ะ {name}',
    'Airina อ่านอยู่นะคะ {name}',
  ],
}
