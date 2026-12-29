import { RadioGroupItem } from '@/components/ui/radio-group'

interface RadioOptionProps {
  value: string
  label: string
  hint?: string
}

export function RadioOption({ value, label, hint }: RadioOptionProps) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 text-base has-[[data-checked]]:border-2 has-[[data-checked]]:border-primary has-[[data-checked]]:bg-accent">
      <RadioGroupItem value={value} />
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium">{label}</span>
        {hint ? <span className="text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  )
}
