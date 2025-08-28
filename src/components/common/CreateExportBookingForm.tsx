'use client'

import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, Package, MapPin, Clock, Building2, ChevronRight, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { datetimeLocalToUTC } from '@/lib/utils'
import { useCargoTypes } from '@/hooks/useCargoTypes'
import DepotOnlySelector from '@/components/common/DepotOnlySelector'
import ContainerTypeSelect from '@/components/common/ContainerTypeSelect'
import { createClient } from '@/lib/supabase/client'
import type { Organization } from '@/lib/types'

interface CreateExportBookingFormProps {
  isVisible: boolean
  onBookingCreated?: (bookingId: string) => void
  onCancel?: () => void
  className?: string
  shippingLines: Organization[]
}

const formSchema = z.object({
  booking_number: z.string().min(1, 'Số booking là bắt buộc'),
  container_type_id: z.string().min(1, 'Loại container là bắt buộc'),
  cargo_type_id: z.string().min(1, 'Loại hàng hóa là bắt buộc'),
  depot_id: z.string().min(1, 'Địa điểm lấy rỗng là bắt buộc'),
  needed_by_datetime: z.string().min(1, 'Thời gian cần lấy là bắt buộc'),
  shipping_line_org_id: z.string().min(1, 'Hãng tàu là bắt buộc'),
  notes: z.string().optional()
})

type FormData = z.infer<typeof formSchema>

/**
 * Form component for creating new export bookings with slide animation
 * @description Provides a form interface for creating export bookings with validation and animation
 * @param isVisible - Whether the form is visible (controls slide animation)
 * @param onBookingCreated - Callback when booking is successfully created
 * @param onCancel - Callback when form is cancelled
 * @param className - Additional CSS classes
 * @param shippingLines - Available shipping lines for selection
 * @returns JSX element for the form
 */
export default function CreateExportBookingForm({
  isVisible,
  onBookingCreated,
  onCancel,
  className,
  shippingLines
}: CreateExportBookingFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const { cargoOptions, loading: cargoLoading, error: cargoError } = useCargoTypes()

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      booking_number: '',
      container_type_id: '',
      cargo_type_id: '',
      depot_id: '',
      needed_by_datetime: '',
      shipping_line_org_id: '',
      notes: ''
    },
    mode: 'onChange'
  })

  // Reset form when visibility changes
  useEffect(() => {
    if (isVisible) {
      setIsExpanded(true)
      // Generate a default booking number
      const now = new Date()
      const defaultBookingNumber = `EXP${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`
      form.setValue('booking_number', defaultBookingNumber)
    } else {
      setIsExpanded(false)
      form.reset()
    }
  }, [isVisible, form])

  const onSubmit = async (data: FormData) => {
    setIsLoading(true)
    
    try {
      const supabase = createClient()
      
      // Get current user
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        throw new Error('Người dùng chưa đăng nhập')
      }

      // Create export booking
      const bookingData = {
        booking_number: data.booking_number.toUpperCase(),
        container_type_id: data.container_type_id,
        cargo_type_id: data.cargo_type_id,
        depot_id: data.depot_id,
        needed_by_datetime: datetimeLocalToUTC(data.needed_by_datetime),
        shipping_line_org_id: data.shipping_line_org_id,
        notes: data.notes || null,
        status: 'AVAILABLE',
        created_by: user.id,
        pick_up_location: data.depot_id // Legacy field support
      }

      const { data: newBooking, error: createError } = await supabase
        .from('export_bookings')
        .insert([bookingData])
        .select('id')
        .single()

      if (createError) {
        throw createError
      }

      // Call success callback
      if (onBookingCreated && newBooking) {
        onBookingCreated(newBooking.id)
      }

      // Reset form
      form.reset()
      
    } catch (error: any) {
      console.error('Error creating export booking:', error)
      form.setError('root', {
        type: 'manual',
        message: error.message || 'Có lỗi xảy ra khi tạo lệnh lấy rỗng'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleCancel = () => {
    form.reset()
    if (onCancel) {
      onCancel()
    }
  }

  return (
    <div className={cn(
      "overflow-hidden transition-all duration-300 ease-in-out",
      isVisible ? "max-h-[800px] opacity-100" : "max-h-0 opacity-0",
      className
    )}>
      <div className="mt-4 border border-green-200 rounded-lg bg-gradient-to-r from-green-50 to-emerald-50">
        {/* Header */}
        <div 
          className="flex items-center justify-between p-4 cursor-pointer hover:bg-green-100 transition-colors"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <div className="flex items-center space-x-2">
            <Package className="h-5 w-5 text-green-600" />
            <h3 className="text-base font-semibold text-green-700">
              Tạo lệnh lấy rỗng mới
            </h3>
          </div>
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-green-600" />
          ) : (
            <ChevronRight className="h-4 w-4 text-green-600" />
          )}
        </div>

        {/* Form Content */}
        <div className={cn(
          "transition-all duration-300 ease-in-out overflow-hidden",
          isExpanded ? "max-h-[700px] opacity-100" : "max-h-0 opacity-0"
        )}>
          <div className="p-4 pt-0 space-y-4">
            {/* Basic Information */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Booking Number */}
              <div className="space-y-2">
                <Label htmlFor="booking_number" className="flex items-center">
                  <Package className="w-4 h-4 mr-2" />
                  Số Booking <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="booking_number"
                  placeholder="Nhập số booking"
                  className="border-border focus:border-primary"
                  {...form.register('booking_number')}
                />
                {form.formState.errors.booking_number && (
                  <p className="text-sm text-red-600">
                    {form.formState.errors.booking_number.message}
                  </p>
                )}
              </div>

              {/* Container Type */}
              <div className="space-y-2">
                <Label htmlFor="container_type_id">Loại Container <span className="text-red-500">*</span></Label>
                <ContainerTypeSelect
                  value={form.watch('container_type_id')}
                  onValueChange={(value) => form.setValue('container_type_id', value)}
                  className="w-full"
                  placeholder="Chọn loại container"
                />
                {form.formState.errors.container_type_id && (
                  <p className="text-sm text-red-600">
                    {form.formState.errors.container_type_id.message}
                  </p>
                )}
              </div>

              {/* Shipping Line */}
              <div className="space-y-2">
                <Label htmlFor="shipping_line_org_id" className="flex items-center">
                  <Building2 className="w-4 h-4 mr-2" />
                  Hãng Tàu <span className="text-red-500">*</span>
                </Label>
                <select
                  id="shipping_line_org_id"
                  className="w-full px-3 py-2 border border-border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  {...form.register('shipping_line_org_id')}
                >
                  <option value="">Chọn hãng tàu</option>
                  {shippingLines.map((line) => (
                    <option key={line.id} value={line.id}>
                      {line.name}
                    </option>
                  ))}
                </select>
                {form.formState.errors.shipping_line_org_id && (
                  <p className="text-sm text-red-600">
                    {form.formState.errors.shipping_line_org_id.message}
                  </p>
                )}
              </div>

              {/* Needed By DateTime */}
              <div className="space-y-2">
                <Label htmlFor="needed_by_datetime" className="flex items-center">
                  <Clock className="w-4 h-4 mr-2" />
                  Thời gian cần lấy <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="needed_by_datetime"
                  type="datetime-local"
                  className="border-border focus:border-primary"
                  {...form.register('needed_by_datetime')}
                />
                {form.formState.errors.needed_by_datetime && (
                  <p className="text-sm text-red-600">
                    {form.formState.errors.needed_by_datetime.message}
                  </p>
                )}
              </div>
            </div>

            {/* Cargo Type */}
            <div className="space-y-2">
              <Label htmlFor="cargo_type_id" className="flex items-center">
                <Package className="w-4 h-4 mr-2" />
                Loại Hàng Hóa <span className="text-red-500">*</span>
              </Label>
              {cargoLoading ? (
                <div className="flex items-center justify-center py-3">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  <span className="text-sm text-muted-foreground">Đang tải danh sách loại hàng hóa...</span>
                </div>
              ) : cargoError ? (
                <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md shadow-sm">
                  {cargoError}
                </div>
              ) : (
                <select
                  id="cargo_type_id"
                  className="w-full px-3 py-2 border border-border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  {...form.register('cargo_type_id')}
                >
                  <option value="">Chọn loại hàng hóa</option>
                  {cargoOptions.map((cargo) => (
                    <option key={cargo.value} value={cargo.value} title={cargo.description}>
                      {cargo.label}
                      {cargo.requiresSpecialHandling && ' (Xử lý đặc biệt)'}
                    </option>
                  ))}
                </select>
              )}
              {form.formState.errors.cargo_type_id && (
                <p className="text-sm text-red-600">
                  {form.formState.errors.cargo_type_id.message}
                </p>
              )}
            </div>

            {/* Location Selection */}
            <div className="space-y-2">
              <DepotOnlySelector
                depotValue={form.watch('depot_id')}
                onDepotChange={(depotId) => {
                  form.setValue('depot_id', depotId)
                  form.clearErrors('depot_id')
                }}
                depotError={form.formState.errors.depot_id?.message}
                required
                depotLabel="Địa điểm lấy rỗng"
              />
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Ghi chú</Label>
              <Textarea
                id="notes"
                placeholder="Ghi chú thêm về lệnh lấy rỗng..."
                className="border-border focus:border-primary min-h-[80px]"
                {...form.register('notes')}
              />
            </div>

            {/* Error Message */}
            {form.formState.errors.root && (
              <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md shadow-sm">
                {form.formState.errors.root.message}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex justify-end space-x-3 pt-4 border-t border-green-200">
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isLoading}
                className="border-green-300 text-green-700 hover:bg-green-50"
              >
                Hủy
              </Button>
              <Button 
                type="button"
                onClick={form.handleSubmit(onSubmit)}
                className="bg-green-600 hover:bg-green-700 text-white"
                disabled={isLoading || cargoLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Đang tạo...
                  </>
                ) : (
                  'Tạo lệnh lấy rỗng'
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}