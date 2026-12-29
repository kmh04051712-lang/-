// 복습하기와 요청 실패 화면의 예시. 복습하기는 스프린트 9에서 실제 데이터로 바꾼다.
import type { MaterialExpression, MaterialSentence } from '@/lib/domain/types'

export const REVIEW_BATCH_SIZE = 10
export const REVIEW_DUE_TOTAL = 13
export const NEXT_REVIEW = { date: '2026-12-30', count: 2 }

export const REVIEW_SENTENCES: MaterialSentence[] = [
  { id: 1, text: 'We missed the last train, and nobody had a car.', ko: '우리는 막차를 놓쳤고, 차가 있는 사람도 없었다.', clear: true },
  { id: 2, text: '"Don\'t worry," she said. "We\'ll figure something out."', ko: '"걱정 마." 그녀가 말했다. "어떻게든 방법을 찾을 거야."', clear: true },
  { id: 3, text: 'Ten minutes later, she had found us a ride.', ko: '10분 뒤 그녀는 우리가 탈 차를 구해 왔다.', clear: true },
  { id: 4, text: 'It turned out her cousin lived nearby.', ko: '알고 보니 그녀의 사촌이 근처에 살고 있었다.', clear: true },
  { id: 5, text: 'We ended up laughing about it the whole way home.', ko: '우리는 결국 집에 가는 내내 그 일로 웃었다.', clear: true },
]

const item = (id: string, sentence: number, text: string, meaning: string, parts: string[], forms: string[], formNote: string, reason: string): MaterialExpression => ({
  id, part: '1', wordId: `${text.replace(' ', '-')}-1`, text, kind: 'phrasal', meaning, sentence, parts, forms, formNote, reason,
})

export const REVIEW_ITEMS: MaterialExpression[] = [
  item('x1', 2, 'figure out', '방법을 찾아내다', ['figure', 'out'], ['figure out', 'figures out', 'figured out', 'figuring out'], 'will 뒤라서 동사의 기본형을 써요.', '막차를 놓쳐 방법이 없는 상황에서 어떻게든 해결책을 찾겠다는 말이다.'),
  item('x2', 4, 'turn out', '알고 보니 ~이다', ['turned out'], ['turn out', 'turns out', 'turned out', 'turning out'], '지난 일이라 -ed가 붙어요.', '몰랐던 사실이 나중에 드러났다는 말이다.'),
  item('x3', 5, 'end up', '결국 ~하게 되다', ['ended up'], ['end up', 'ends up', 'ended up', 'ending up'], '지난 일이라 -ed가 붙어요.', '예상하지 못한 결말을 말한다.'),
]

export const SAMPLE_VIDEO_URL = 'https://www.youtube.com/watch?v=abc123xyz00'
