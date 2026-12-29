'use client'

import { PICKER_OPTIONS, type PickerValue } from '@/mockup/lib/screens'
import { cn } from '@/lib/utils'

interface ScreenPickerProps {
  value: PickerValue
  onChange: (value: PickerValue) => void
  lifted?: boolean
}

export function ScreenPicker({ value, onChange, lifted }: ScreenPickerProps) {
  return (
    <div
      className={cn(
        'fixed right-4 z-40 flex w-44 flex-col gap-1 rounded-lg border bg-card p-2',
        lifted ? 'bottom-24' : 'bottom-4',
      )}
    >
      <label htmlFor="screen-picker" className="text-sm font-medium text-muted-foreground">
        시안 보기
      </label>
      <select
        id="screen-picker"
        value={value}
        onChange={(event) => onChange(event.target.value as PickerValue)}
        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground"
      >
        {PICKER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}
