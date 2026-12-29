import { useId } from 'react'
import { Input } from '@/components/ui/input'

interface LinkFieldProps {
  value: string
  onChange?: (value: string) => void
  readOnly?: boolean
}

export function LinkField({ value, onChange, readOnly }: LinkFieldProps) {
  const id = useId()

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-medium">
        유튜브 링크 (공개 영상만)
      </label>
      <Input
        id={id}
        type="url"
        inputMode="url"
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange?.(event.target.value)}
      />
    </div>
  )
}
