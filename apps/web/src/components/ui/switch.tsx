import { cn } from '@/lib/utils'

/** Interruptor accesible (role="switch") con el turquesa de la marca. */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  ...props
}: Omit<React.ComponentProps<'button'>, 'onChange'> & {
  checked: boolean
  onCheckedChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50',
        checked ? 'border-primary bg-primary/25' : 'border-white/30 bg-transparent',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'inline-block size-4 rounded-full transition-transform',
          checked ? 'translate-x-6 bg-primary' : 'translate-x-1 bg-white/60',
        )}
      />
    </button>
  )
}
