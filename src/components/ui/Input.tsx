import * as React from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
  leftIcon?: React.ReactNode
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, leftIcon, id, ...props }, ref) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-creora-text"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-creora-muted">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            className={cn(
              'flex h-10 w-full rounded-xl border border-creora-border bg-white px-3.5 py-2 text-sm text-creora-text placeholder:text-creora-muted/75 transition-colors focus:border-creora-purple focus:outline-none focus:ring-2 focus:ring-creora-purple/20 disabled:cursor-not-allowed disabled:bg-creora-bg disabled:opacity-60',
              leftIcon && 'pl-10',
              error && 'border-status-danger-text/60 focus:border-status-danger-text focus:ring-status-danger-text/20',
              className
            )}
            {...props}
          />
        </div>
        {error ? (
          <p className="text-xs text-status-danger-text">{error}</p>
        ) : hint ? (
          <p className="text-xs text-creora-muted">{hint}</p>
        ) : null}
      </div>
    )
  }
)
Input.displayName = 'Input'

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
  hint?: string
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const generatedId = React.useId()
    const textareaId = id ?? generatedId

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={textareaId}
            className="block text-xs font-medium text-creora-text"
          >
            {label}
          </label>
        )}
        <textarea
          id={textareaId}
          ref={ref}
          className={cn(
            'flex min-h-[96px] w-full rounded-xl border border-creora-border bg-white px-3.5 py-2.5 text-sm text-creora-text placeholder:text-creora-muted/75 transition-colors focus:border-creora-purple focus:outline-none focus:ring-2 focus:ring-creora-purple/20 disabled:cursor-not-allowed disabled:bg-creora-bg disabled:opacity-60',
            error && 'border-status-danger-text/60 focus:border-status-danger-text focus:ring-status-danger-text/20',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="text-xs text-status-danger-text">{error}</p>
        ) : hint ? (
          <p className="text-xs text-creora-muted">{hint}</p>
        ) : null}
      </div>
    )
  }
)
Textarea.displayName = 'Textarea'

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: Array<{ value: string; label: string }>
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, options, id, ...props }, ref) => {
    const generatedId = React.useId()
    const selectId = id ?? generatedId

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-medium text-creora-text"
          >
            {label}
          </label>
        )}
        <select
          id={selectId}
          ref={ref}
          className={cn(
            'flex h-10 w-full rounded-xl border border-creora-border bg-white px-3.5 py-2 text-sm text-creora-text transition-colors focus:border-creora-purple focus:outline-none focus:ring-2 focus:ring-creora-purple/20 disabled:cursor-not-allowed disabled:bg-creora-bg disabled:opacity-60',
            error && 'border-status-danger-text/60',
            className
          )}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {error && <p className="text-xs text-status-danger-text">{error}</p>}
      </div>
    )
  }
)
Select.displayName = 'Select'
