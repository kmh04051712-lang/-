import { AppShell } from '@/components/app-shell'
import { MaterialProvider } from '@/components/material-provider'
import { NotebookProvider } from '@/components/notebook-provider'
import { ReviewProvider } from '@/components/review-provider'
import { StoryProvider } from '@/components/story-provider'

export default function Page() {
  return (
    <NotebookProvider>
      <MaterialProvider>
        <StoryProvider>
          <ReviewProvider>
            <AppShell />
          </ReviewProvider>
        </StoryProvider>
      </MaterialProvider>
    </NotebookProvider>
  )
}
