// Sample Thai mock speech for Live Simulation. Airina always refers to herself by name.
// Placeholders: {name} viewer(s) · {gift} gift name · {count} quantity or likes.
// Audio can be paired only with fixed text (no placeholders), so the subtitle always matches
// what is heard. The fixed lines below are the ones `npm run voice` renders with Airina's voice;
// when voiced lines exist in a category, Airina prefers them.
import type { SpeechCategory } from '../../live/speech.ts'

export const SAMPLE_LINES: Record<SpeechCategory, string[]> = {
  join: [
    'สวัสดีค่ะทุกคน ยินดีต้อนรับเข้าไลฟ์ของ Airina นะคะ',
    'สวัสดีค่า... Airina เองค่ะ ฝากตัวด้วยนะคะ',
    'ยินดีต้อนรับค่ะ มานั่งเล่นกับ Airina ในห้องลาเวนเดอร์กันนะคะ',
    'สวัสดีค่ะ {name} ยินดีต้อนรับเข้าห้องของ Airina นะคะ',
    '{name} มาแล้ว สวัสดีค่ะ นั่งพักกับ Airina ก่อนนะคะ',
  ],
  follow: [
    'ขอบคุณที่กดติดตาม Airina นะคะ',
    'ว้าว มีคนกดติดตามเพิ่มด้วย Airina ดีใจมากเลยค่ะ',
    'ขอบคุณ {name} ที่กดติดตาม Airina นะคะ ดีใจมากเลย',
  ],
  gift: [
    'ขอบคุณสำหรับของขวัญนะคะ Airina ดีใจมากเลย',
    'ของขวัญน่ารักมากเลยค่ะ ขอบคุณนะคะ',
    'ขอบคุณ {name} สำหรับ {gift} {count} ชิ้นนะคะ',
  ],
  giftBig: [
    'โอ้โห ของขวัญใหญ่มากเลย Airina ขอบคุณจากใจเลยนะคะ',
    'ขอบคุณมาก ๆ เลยค่ะ Airina จะตั้งใจไลฟ์ให้สนุกที่สุดเลย',
    'โอ้โห {name} ส่ง {gift} มาให้ Airina เลยเหรอคะ ขอบคุณจากใจเลยนะคะ',
  ],
  likes: [
    'หัวใจเต็มห้องเลย ขอบคุณทุกคนที่กดไลก์ให้ Airina นะคะ',
    'ขอบคุณสำหรับหัวใจนะคะ Airina อบอุ่นใจมากเลย',
    'ครบ {count} ไลก์แล้ว ขอบคุณทุกคนนะคะ',
  ],
  hello: [
    'สวัสดีค่ะ วันนี้เป็นยังไงบ้างคะ',
    'สวัสดีค่า Airina ดีใจที่ได้เจอนะคะ',
    'สวัสดีค่ะ {name} วันนี้เป็นยังไงบ้างคะ',
  ],
  wellbeing: [
    'Airina สบายดีค่ะ ขอบคุณที่ถามนะคะ',
    'วันนี้ Airina สดใสมากเลยค่ะ แล้วทุกคนล่ะคะ',
    'Airina สบายดีค่ะ ขอบคุณที่ถามนะคะ {name}',
  ],
  name: [
    'Airina ค่ะ ฝากตัวด้วยนะคะ',
    'Airina ค่ะ ฝากตัวด้วยนะคะ {name}',
  ],
  compliment: [
    'เขินเลยค่ะ ขอบคุณนะคะ',
    'ขอบคุณค่ะ Airina ดีใจมากเลย',
    'เขินเลยค่ะ ขอบคุณนะคะ {name}',
  ],
  question: [
    'คำถามน่าสนใจมากเลยค่ะ ขอ Airina คิดแป๊บนึงนะคะ',
    'อืม Airina ว่าเรื่องนี้น่าคุยมากเลยค่ะ',
    'คำถามน่าสนใจมากเลยค่ะ {name} ขอ Airina คิดแป๊บนึงนะคะ',
  ],
  chat: [
    'ขอบคุณที่มาคุยกับ Airina นะคะ',
    'จริงด้วยค่ะ',
    'Airina อ่านอยู่นะคะ',
    'ขอบคุณที่มาคุยกับ Airina นะคะ {name}',
  ],
}
