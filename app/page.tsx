import { AppShell } from '@/components/app-shell'
import { MemeProvider } from '@/components/meme-provider'
import { ReviewProvider } from '@/components/review-provider'
import { StoryProvider } from '@/components/story-provider'

export default function Page() {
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
