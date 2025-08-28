'use client'

import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Plus, Loader2, Package, ImageIcon, FileText, ArrowRightLeft } from 'lucide-react'
import AvailableExportBookingsCombobox from '@/components/common/AvailableExportBookingsCombobox'
import CreateExportBookingForm from '@/components/common/CreateExportBookingForm'
import { addImportContainer, createPairedOrdersAndRequest } from '@/lib/actions/dispatcher'
import { validateContainerNumber, datetimeLocalToUTC, utcToDatetimeLocal } from '@/lib/utils'
import { useCargoTypes } from '@/hooks/useCargoTypes'
import ImageUploader from '@/components/common/ImageUploader'
import DocumentUploader from '@/components/common/DocumentUploader'
import DepotOnlySelector from '@/components/common/DepotOnlySelector'
import ContainerTypeSelect from '@/components/common/ContainerTypeSelect'
import ContainerTagInput from '@/components/common/ContainerTagInput'
import { createClient } from '@/lib/supabase/client'
import type { Organization } from '@/lib/types'
interface CreateImportContainerForm {
  container_numbers: string[];
  container_type_id: string;
  cargo_type_id: string;
  depot_id: string;
  available_from_datetime: string;
  shipping_line_org_id: string;
  condition_images?: string[];
  attached_documents?: string[];
  is_listed_on_marketplace?: boolean;
}
import { useId } from 'react'

interface AddImportContainerFormProps {
  shippingLines: Organization[]
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

const formSchema = z.object({
  container_numbers: z.array(z.string())
    .min(1, 'Phải có ít nhất một số container')
    .refine(
      (containers) => {
        return containers.every(container => {
          const result = validateContainerNumber(container)
          return result
        })
      },
      {
        message: 'Tất cả số container phải đúng định dạng ISO 6346'
      }
    ),
  container_type_id: z.string().min(1, 'Loại container là bắt buộc'),
  cargo_type_id: z.string().min(1, 'Loại hàng hóa là bắt buộc'),
  depot_id: z.string().min(1, 'Địa điểm dỡ hàng là bắt buộc'),
  available_from_datetime: z.string().min(1, 'Thời gian rảnh là bắt buộc'),
  shipping_line_org_id: z.string().min(1, 'Hãng tàu là bắt buộc'),
  condition_images: z.array(z.string()).optional(),
  attached_documents: z.array(z.string()).optional(),
  is_listed_on_marketplace: z.boolean().optional(),
  // Instant pairing options
  instant_pairing_option: z.enum(['none', 'existing', 'new']).optional().default('none')
})

type FormData = z.infer<typeof formSchema>

export default function AddImportContainerForm({ 
  shippingLines, 
  isOpen: externalIsOpen,
  onOpenChange: externalOnOpenChange 
}: AddImportContainerFormProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [userId, setUserId] = useState<string>('')
  const containerId = useId()
  const [isCheckingContainer, setIsCheckingContainer] = useState(false)
  const [containerNumberError, setContainerNumberError] = useState<string>('')
  const [containerNumberWarning, setContainerNumberWarning] = useState<string>('')
  const { cargoOptions, loading: cargoLoading, error: cargoError } = useCargoTypes()
  const [instantPairingOption, setInstantPairingOption] = useState<'none' | 'existing' | 'new'>('none')
  const [selectedExportBookingId, setSelectedExportBookingId] = useState<string | undefined>(undefined)

  // Use external control if provided, otherwise use internal state
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen
  const setIsOpen = externalOnOpenChange || setInternalIsOpen

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      container_numbers: [],
      container_type_id: '',
      cargo_type_id: '',
      depot_id: '',
      available_from_datetime: '',
      shipping_line_org_id: '',
      condition_images: [],
      attached_documents: [],
      is_listed_on_marketplace: false,
      instant_pairing_option: 'none'
    },
    mode: 'all' // Enable validation on change and blur
  })

  // Get current user ID for file uploads
  useEffect(() => {
    const getCurrentUser = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        setUserId(user.id)
      }
    }
    getCurrentUser()
  }, [])

  // Validate container numbers for duplicates
  const validateContainersForDuplicates = async (containerNumbers: string[]) => {
    if (!containerNumbers.length) return

    console.log('🔍 Validating container numbers:', containerNumbers)
    setIsCheckingContainer(true)

    try {
      // Check for duplicates in database
      const supabase = createClient()
      const { data: existingContainers, error } = await supabase
        .from('import_containers')
        .select('container_numbers')
        .not('container_numbers', 'is', null)

      if (error) {
        console.error('❌ Database error during validation:', error)
        form.setError('container_numbers', {
          type: 'manual',
          message: 'Lỗi kiểm tra cơ sở dữ liệu'
        })
        return
      }

      if (existingContainers && existingContainers.length > 0) {
        // Flatten all existing container numbers from arrays
        const allExistingContainers = existingContainers.flatMap(row => 
          Array.isArray(row.container_numbers) ? row.container_numbers : []
        )
        
        const foundDuplicates = containerNumbers.filter(container => 
          allExistingContainers.includes(container.toUpperCase())
        )
        
        if (foundDuplicates.length > 0) {
          console.log('⚠️ Duplicate containers found:', foundDuplicates)
          form.setError('container_numbers', {
            type: 'manual',
            message: `Các container sau đã tồn tại: ${foundDuplicates.join(', ')}`
          })
          return
        }
      }

      console.log('✅ Container validation passed')
      form.clearErrors('container_numbers')
    } catch (error) {
      console.error('❌ Unexpected error during validation:', error)
      form.setError('container_numbers', {
        type: 'manual',
        message: 'Lỗi không xác định khi kiểm tra container'
      })
    } finally {
      setIsCheckingContainer(false)
    }
  }

  // Handle form submission
  const onSubmit = async (data: FormData) => {
    setIsLoading(true)
    
    try {
      // Convert datetime to UTC for proper storage
      const processedData = {
        container_numbers: data.container_numbers.map(c => c.toUpperCase()),
        container_type_id: data.container_type_id,
        cargo_type_id: data.cargo_type_id,
        depot_id: data.depot_id,
        available_from_datetime: datetimeLocalToUTC(data.available_from_datetime),
        shipping_line_org_id: data.shipping_line_org_id,
        condition_images: data.condition_images || [],
        attached_documents: data.attached_documents || [],
        is_listed_on_marketplace: data.is_listed_on_marketplace || false
      } as CreateImportContainerForm
      
      console.log('Processed data:', processedData)
      console.log('Instant pairing option:', instantPairingOption)
      console.log('Selected export booking ID:', selectedExportBookingId)
      
      // Handle instant pairing logic
      if (instantPairingOption === 'existing' && selectedExportBookingId) {
        // Use existing export booking for pairing
        await createPairedOrdersAndRequest(
          processedData,
          undefined,
          'existing',
          selectedExportBookingId
        )
      } else if (instantPairingOption === 'new') {
        // Check if CreateExportBookingForm has created a booking
        if (selectedExportBookingId) {
          // Use the newly created booking for pairing
          await createPairedOrdersAndRequest(
            processedData,
            undefined,
            'existing',
            selectedExportBookingId
          )
        } else {
          // No booking created yet, just create import container
          await addImportContainer(processedData)
        }
      } else {
        // No instant pairing, just create import container
        await addImportContainer(processedData)
      }
      
      // Reset form and close dialog
      form.reset()
      setContainerNumberError('')
      setContainerNumberWarning('')
      setInstantPairingOption('none')
      setSelectedExportBookingId(undefined)
      if (externalOnOpenChange) {
        externalOnOpenChange(false)
      } else {
        setIsOpen(false)
      }
    } catch (error: any) {
      console.error('Error adding container:', error)
      form.setError('root', { 
        type: 'manual', 
        message: error.message || 'Có lỗi xảy ra. Vui lòng thử lại.' 
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      {!externalIsOpen && !externalOnOpenChange && (
        <DialogTrigger asChild>
          <Button className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white shadow-md hover:shadow-lg transition-all duration-200 font-medium">
            <Plus className="mr-2 h-4 w-4" />
            Tạo Lệnh Trả Rỗng
          </Button>
        </DialogTrigger>
      )}
      
      <DialogContent 
        className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto"
        aria-label="Form tạo lệnh trả rỗng container"
      >
        <DialogHeader>
          <DialogTitle className="text-text-primary">Tạo Lệnh Trả Rỗng</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-text-primary border-b pb-2">
              Thông tin Container
            </h3>
            
            <div className="space-y-4">
              {/* Số Container */}
              <div className="space-y-2">
                <Label>Số Container <span className="text-red-500">*</span></Label>
                <ContainerTagInput
                  value={form.watch('container_numbers') || []}
                  onChange={(containers) => {
                    form.setValue('container_numbers', containers)
                    validateContainersForDuplicates(containers)
                  }}
                  placeholder="Nhập số container (ví dụ: ABCD1234567)"
                  className="w-full"
                />
                {isCheckingContainer && (
                  <div className="text-sm text-gray-500 flex items-center">
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Đang kiểm tra số container...
                  </div>
                )}
                {form.formState.errors.container_numbers && (
                  <div className="text-sm text-red-500" role="alert">
                    {form.formState.errors.container_numbers.message}
                  </div>
                )}
              </div>

              {/* Loại Container */}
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

              {/* Hãng Tàu */}
              <div className="space-y-2">
                <Label htmlFor="shipping_line_org_id">Hãng Tàu <span className="text-red-500">*</span></Label>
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

              {/* Hạn trả rỗng */}
              <div className="space-y-2">
                <Label htmlFor="available_from_datetime">Hạn Trả Rỗng <span className="text-red-500">*</span></Label>
                <Input
                  id="available_from_datetime"
                  type="datetime-local"
                  className="border-border focus:border-primary"
                  {...form.register('available_from_datetime')}
                />
                {form.formState.errors.available_from_datetime && (
                  <p className="text-sm text-red-600">
                    {form.formState.errors.available_from_datetime.message}
                  </p>
                )}
              </div>

              {/* Loại Hàng Hóa */}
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
                  depotLabel="Depot/Địa điểm"
                />
              </div>
            </div>
          </div>

          {/* File Upload Section */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-text-primary border-b pb-2">
              Hình ảnh & Chứng từ
            </h3>
            
            {/* Container Condition Images */}
            <div className="space-y-3">
              <Label className="flex items-center text-base font-medium">
                <ImageIcon className="w-5 h-5 mr-2 text-primary" />
                Hình ảnh tình trạng container
              </Label>
                              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 bg-gray-50 shadow-sm">
                  <ImageUploader
                  value={form.watch('condition_images') || []}
                  onChange={(urls) => form.setValue('condition_images', urls)}
                  userId={userId}
                  containerId={containerId}
                  maxFiles={5}
                  required={true}
                  label=""
                  description=""
                />
              </div>
              {form.formState.errors.condition_images && (
                <p className="text-sm text-red-600">
                  {form.formState.errors.condition_images.message}
                </p>
              )}
            </div>

            {/* Attached Documents */}
            <div className="space-y-3">
              <Label className="flex items-center text-base font-medium">
                <FileText className="w-5 h-5 mr-2 text-primary" />
                Đính kèm chứng từ
              </Label>
                              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 bg-gray-50 shadow-sm">
                  <DocumentUploader
                  value={form.watch('attached_documents') || []}
                  onChange={(urls) => form.setValue('attached_documents', urls)}
                  userId={userId}
                  containerId={containerId}
                  maxFiles={10}
                  required={false}
                  label=""
                  description=""
                />
              </div>
            </div>
          </div>

          {/* Marketplace Option */}
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-text-primary border-b pb-2">
              Tùy chọn khác
            </h3>
            
            <div className="flex items-center space-x-2 p-3 bg-gray-50 rounded-lg shadow-sm">
              <Checkbox
                id="is_listed_on_marketplace"
                {...form.register('is_listed_on_marketplace')}
              />
              <Label htmlFor="is_listed_on_marketplace" className="text-sm font-medium">
                Đăng lên Marketplace để tìm kiếm cơ hội Re-use
              </Label>
            </div>
          </div>

          {/* Instant Pairing Section */}
          <fieldset className="space-y-4 p-4 border border-gray-200 rounded-lg bg-gradient-to-r from-blue-50 to-indigo-50">
            <legend className="flex items-center space-x-2 px-2 text-base font-semibold text-blue-700">
              <ArrowRightLeft className="h-4 w-4" />
              <span>Ghép nối Nhanh (Tùy chọn)</span>
            </legend>
            
            <p className="text-sm text-gray-600 mb-4">
              Tự động ghép nối với lệnh lấy rỗng để tối ưu hóa việc vận chuyển
            </p>

            <RadioGroup
              value={instantPairingOption}
              onValueChange={(value: 'none' | 'existing' | 'new') => {
                setInstantPairingOption(value)
                form.setValue('instant_pairing_option', value)
              }}
              className="space-y-3"
            >
              <div className="flex items-center space-x-3 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 transition-colors">
                <RadioGroupItem value="none" id="pairing-none" />
                <Label htmlFor="pairing-none" className="flex-1 cursor-pointer">
                  <div className="font-medium">Không ghép nối</div>
                  <div className="text-sm text-gray-500">Chỉ tạo lệnh dỡ hàng</div>
                </Label>
              </div>

              <div className="flex items-center space-x-3 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 transition-colors">
                <RadioGroupItem value="existing" id="pairing-existing" />
                <Label htmlFor="pairing-existing" className="flex-1 cursor-pointer">
                  <div className="font-medium">Ghép với lệnh lấy rỗng có sẵn</div>
                  <div className="text-sm text-gray-500">Tìm kiếm và ghép với lệnh phù hợp</div>
                </Label>
              </div>

              <div className="flex items-center space-x-3 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 transition-colors">
                <RadioGroupItem value="new" id="pairing-new" />
                <Label htmlFor="pairing-new" className="flex-1 cursor-pointer">
                  <div className="font-medium">Tạo lệnh lấy rỗng mới</div>
                  <div className="text-sm text-gray-500">Tạo lệnh lấy rỗng và ghép nối ngay</div>
                </Label>
              </div>
            </RadioGroup>

            {/* Available Export Bookings Combobox */}
            {instantPairingOption === 'existing' && (
              <div className="mt-4 space-y-3">
                <Label className="text-sm font-medium text-gray-700">
                  Chọn lệnh lấy rỗng có sẵn
                </Label>
                <AvailableExportBookingsCombobox
                  value={selectedExportBookingId}
                  onValueChange={setSelectedExportBookingId}
                  placeholder="Tìm kiếm lệnh lấy rỗng..."
                  className="w-full"
                />
                {selectedExportBookingId && (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-sm text-green-700 font-medium">
                      ✅ Đã chọn lệnh lấy rỗng để ghép nối
                    </p>
                    <p className="text-xs text-green-600 mt-1">
                      Container sẽ được tự động ghép nối với lệnh này sau khi tạo
                    </p>
                  </div>
                )}
              </div>
            )}

            <CreateExportBookingForm
              isVisible={instantPairingOption === 'new'}
              shippingLines={shippingLines}
              onBookingCreated={(bookingId) => {
                setSelectedExportBookingId(bookingId)
                // Optionally show success message
                console.log('New export booking created:', bookingId)
              }}
              onCancel={() => {
                form.setValue('instant_pairing_option', 'none')
                setInstantPairingOption('none')
              }}
              className="mt-4"
            />
          </fieldset>

          {/* Thông báo lỗi chung */}
          {form.formState.errors.root && (
            <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md shadow-sm">
              {form.formState.errors.root.message}
            </div>
          )}

          <div className="flex justify-end space-x-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (externalOnOpenChange) {
                  externalOnOpenChange(false)
                } else {
                  setIsOpen(false)
                }
              }}
              disabled={isLoading}
            >
              Hủy
            </Button>
            <Button 
              type="submit" 
              className="bg-primary hover:bg-primary/90"
              disabled={isLoading || cargoLoading || !userId}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Đang lưu...
                </>
              ) : (
                'Lưu'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}