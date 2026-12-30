import type { Metadata, Viewport } from 'next'
import { Inter, Noto_Sans_KR } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', adjustFontFallback: false })
const notoSansKr = Noto_Sans_KR({ subsets: ['latin'], variable: '--font-noto-kr', adjustFontFallback: false })

export const metadata: Metadata = {
  title: '표현노트',
  description: '영어 글이나 영상에서 표현을 고르고, 이야기 속 빈칸을 채워 잊지 않게 익히는 학습 노트',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#F7F7F8',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko" className={`${inter.variable} ${notoSansKr.variable} bg-background`}>
      <body>{children}</body>
    </html>
  )
}
