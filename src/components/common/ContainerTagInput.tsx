'use client'

import React, { useState, useRef, KeyboardEvent, forwardRef, useImperativeHandle } from 'react'
import { X, Plus, AlertCircle, CheckCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { validateContainerNumber } from '@/lib/utils'
import { cn } from '@/lib/utils'

interface ContainerTagInputProps {
  label?: string
  placeholder?: string
  value: string[]
  onChange: (containers: string[]) => void
  onValidationChange?: (isValid: boolean, errors: string[]) => void
  maxContainers?: number
  disabled?: boolean
  className?: string
  required?: boolean
  'aria-describedby'?: string
}

export interface ContainerTagInputRef {
  focus: () => void
  addContainer: (container: string) => boolean
  clear: () => void
}

/**
 * Component nhập liệu dạng tag/badge cho nhiều container với validation ISO6346
 * @description Cho phép người dùng nhập nhiều số container, hiển thị dưới dạng badge với validation real-time
 * @param props - Props của component
 * @returns JSX Element
 */
const ContainerTagInput = forwardRef<ContainerTagInputRef, ContainerTagInputProps>((
  {
    label = 'Số Container',
    placeholder = 'Nhập số container (VD: ABCD1234567)',
    value = [],
    onChange,
    onValidationChange,
    maxContainers = 50,
    disabled = false,
    className,
    required = false,
    'aria-describedby': ariaDescribedBy
  },
  ref
) => {
  const [inputValue, setInputValue] = useState('')
  const [inputError, setInputError] = useState('')
  const [duplicateError, setDuplicateError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    addContainer: (container: string) => {
      const normalizedContainer = container.toUpperCase().trim()
      if (addContainer(normalizedContainer)) {
        return true
      }
      return false
    },
    clear: () => {
      onChange([])
      setInputValue('')
      setInputError('')
      setDuplicateError('')
    }
  }), [onChange])

  /**
   * Validate container number and check for duplicates
   * @param container - Container number to validate
   * @returns Object with validation result and error message
   */
  const validateContainer = (container: string): { isValid: boolean; error: string } => {
    if (!container.trim()) {
      return { isValid: false, error: 'Số container không được để trống' }
    }

    const normalizedContainer = container.toUpperCase().trim()

    // Check length first
    if (normalizedContainer.length !== 11) {
      return { isValid: false, error: 'Số container phải có đúng 11 ký tự' }
    }

    // Check ISO6346 format
    if (!validateContainerNumber(normalizedContainer)) {
      return { isValid: false, error: 'Số container không đúng định dạng ISO6346' }
    }

    // Check for duplicates
    if (value.includes(normalizedContainer)) {
      return { isValid: false, error: 'Số container đã tồn tại' }
    }

    // Check max containers limit
    if (value.length >= maxContainers) {
      return { isValid: false, error: `Chỉ được nhập tối đa ${maxContainers} container` }
    }

    return { isValid: true, error: '' }
  }

  /**
   * Add container to the list
   * @param container - Container number to add
   * @returns Success status
   */
  const addContainer = (container: string): boolean => {
    const validation = validateContainer(container)
    
    if (!validation.isValid) {
      setInputError(validation.error)
      return false
    }

    const normalizedContainer = container.toUpperCase().trim()
    const newContainers = [...value, normalizedContainer]
    onChange(newContainers)
    setInputValue('')
    setInputError('')
    setDuplicateError('')

    // Notify parent about validation status
    if (onValidationChange) {
      onValidationChange(true, [])
    }

    return true
  }

  /**
   * Remove container from the list
   * @param containerToRemove - Container number to remove
   */
  const removeContainer = (containerToRemove: string) => {
    const newContainers = value.filter(container => container !== containerToRemove)
    onChange(newContainers)
    
    // Clear duplicate error if removing the duplicate
    if (duplicateError && !newContainers.includes(containerToRemove)) {
      setDuplicateError('')
    }

    // Notify parent about validation status
    if (onValidationChange) {
      const errors = newContainers.length === 0 && required ? ['Cần ít nhất một container'] : []
      onValidationChange(errors.length === 0, errors)
    }
  }

  /**
   * Handle input change with real-time validation
   * @param inputValue - Current input value
   */
  const handleInputChange = (inputValue: string) => {
    setInputValue(inputValue)
    
    // Clear errors when user starts typing
    if (inputError) setInputError('')
    if (duplicateError) setDuplicateError('')

    // Real-time validation for complete container numbers
    if (inputValue.length === 11) {
      const validation = validateContainer(inputValue)
      if (!validation.isValid) {
        setInputError(validation.error)
      }
    }
  }

  /**
   * Handle keyboard events
   * @param e - Keyboard event
   */
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault()
      if (inputValue.trim()) {
        addContainer(inputValue.trim())
      }
    } else if (e.key === 'Backspace' && !inputValue && value.length > 0) {
      // Remove last container when backspace is pressed on empty input
      removeContainer(value[value.length - 1])
    }
  }

  /**
   * Handle input blur - add container if valid
   */
  const handleBlur = () => {
    if (inputValue.trim()) {
      addContainer(inputValue.trim())
    }
  }

  // Calculate validation status for parent component
  const hasErrors = inputError || duplicateError || (required && value.length === 0)
  const validationErrors: string[] = []
  if (inputError) validationErrors.push(inputError)
  if (duplicateError) validationErrors.push(duplicateError)
  if (required && value.length === 0) validationErrors.push('Cần ít nhất một container')

  return (
    <div className={cn('space-y-2', className)}>
      {label && (
        <Label className="text-sm font-medium text-gray-700">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </Label>
      )}
      
      <div className="space-y-2">
        {/* Container Tags Display */}
        {value.length > 0 && (
          <div className="flex flex-wrap gap-2 p-3 bg-gray-50 rounded-md border min-h-[2.5rem]">
            {value.map((container, index) => (
              <Badge
                key={`${container}-${index}`}
                variant="secondary"
                className="flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
              >
                <CheckCircle className="h-3 w-3" />
                <span className="font-mono text-xs">{container}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => removeContainer(container)}
                    className="ml-1 hover:bg-blue-300 rounded-full p-0.5 transition-colors"
                    aria-label={`Xóa container ${container}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </Badge>
            ))}
          </div>
        )}

        {/* Input Field */}
        <div className="relative">
          <Input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value.toUpperCase())}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            placeholder={placeholder}
            disabled={disabled || value.length >= maxContainers}
            className={cn(
              'font-mono',
              hasErrors && 'border-red-500 focus:border-red-500',
              value.length >= maxContainers && 'bg-gray-100'
            )}
            aria-describedby={ariaDescribedBy}
            aria-invalid={!!hasErrors}
          />
          
          {/* Add Button */}
          {inputValue.trim() && (
            <button
              type="button"
              onClick={() => addContainer(inputValue.trim())}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-gray-100 rounded transition-colors"
              aria-label="Thêm container"
            >
              <Plus className="h-4 w-4 text-gray-500" />
            </button>
          )}
        </div>

        {/* Helper Text and Errors */}
        <div className="space-y-1">
          {/* Container Count */}
          <div className="flex justify-between items-center text-xs text-gray-500">
            <span>
              {value.length > 0 && `${value.length} container${value.length > 1 ? 's' : ''}`}
              {maxContainers < 999 && ` (tối đa ${maxContainers})`}
            </span>
            <span className="text-gray-400">
              Enter, dấu phẩy hoặc khoảng trắng để thêm
            </span>
          </div>

          {/* Error Messages */}
          {inputError && (
            <div className="flex items-center gap-1 text-sm text-red-600" role="alert">
              <AlertCircle className="h-4 w-4" />
              <span>{inputError}</span>
            </div>
          )}
          
          {duplicateError && (
            <div className="flex items-center gap-1 text-sm text-red-600" role="alert">
              <AlertCircle className="h-4 w-4" />
              <span>{duplicateError}</span>
            </div>
          )}

          {required && value.length === 0 && !inputError && (
            <div className="flex items-center gap-1 text-sm text-red-600" role="alert">
              <AlertCircle className="h-4 w-4" />
              <span>Cần ít nhất một container</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})

ContainerTagInput.displayName = 'ContainerTagInput'

export default ContainerTagInput