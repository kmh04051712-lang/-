import type { Metadata } from 'next'
import { TranscribeTest } from '@/components/transcribe-test'

export const metadata: Metadata = { title: '받아쓰기 시험 | 표현노트' }

export default function TranscribeTestPage() {
  return <TranscribeTest />
}
