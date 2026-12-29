import type { Metadata } from 'next'
import { StorageTest } from '@/components/storage-test'

export const metadata: Metadata = { title: '저장 시험 | 표현노트' }

export default function StorageTestPage() {
  return <StorageTest />
}
