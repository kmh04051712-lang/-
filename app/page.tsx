import { AppShell } from '@/components/app-shell'
import { MaterialProvider } from '@/components/material-provider'
import { MemeProvider } from '@/components/meme-provider'
import { NotebookProvider } from '@/components/notebook-provider'
import { ReviewProvider } from '@/components/review-provider'
import { StoryProvider } from '@/components/story-provider'

export default function Page() {
  return (
    <NotebookProvider>
      <MemeProvider>
        <MaterialProvider>
          <StoryProvider>
            <ReviewProvider>
              <AppShell />
            </ReviewProvider>
          </StoryProvider>
        </MaterialProvider>
      </MemeProvider>
    </NotebookProvider>
  )
}
