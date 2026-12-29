import { AppShell } from '@/mockup/components/app-shell'
import { MemeProvider } from '@/mockup/components/meme-provider'
import { ReviewProvider } from '@/mockup/components/review-provider'
import { StoryProvider } from '@/mockup/components/story-provider'

export default function MockupPage() {
  return (
    <MemeProvider>
      <StoryProvider>
        <ReviewProvider>
          <AppShell />
        </ReviewProvider>
      </StoryProvider>
    </MemeProvider>
  )
}
