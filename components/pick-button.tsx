import { Button } from '@/components/ui/button'

interface PickButtonProps {
  onClick: () => void
  disabled?: boolean
}

export function PickButton({ onClick, disabled }: PickButtonProps) {
  return (
    <Button type="button" size="lg" onClick={onClick} disabled={disabled} className="self-start">
      표현 뽑기
    </Button>
  )
}
