'use client'

import { Button } from '@/components/ui/button'
import { useMeme } from '@/mockup/components/meme-provider'

interface PickButtonProps {
  onClick: () => void
  disabled?: boolean
}

export function PickButton({ onClick, disabled }: PickButtonProps) {
  const { pickLabel } = useMeme()

  return (
    <Button type="button" size="lg" onClick={onClick} disabled={disabled} className="self-start">
      <span>{pickLabel.main}</span>
      {pickLabel.sub ? <span className="text-sm font-normal">{pickLabel.sub}</span> : null}
    </Button>
  )
}
