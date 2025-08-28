'use client'

import { useState, useEffect } from 'react'
import { Check, ChevronsUpDown, Search, Package, MapPin, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { createClient } from '@/lib/supabase/client'
import { formatStoredDateTimeVN } from '@/lib/utils'
import type { ExportBooking, Organization } from '@/lib/types'

interface AvailableExportBooking extends ExportBooking {
  shipping_line?: Organization
  container_type?: {
    name: string
    code: string
  }
  depot?: {
    name: string
    address: string
  }
}

interface AvailableExportBookingsComboboxProps {
  value?: string
  onValueChange: (value: string | undefined) => void
  placeholder?: string
  className?: string
  disabled?: boolean
}

/**
 * Combobox component for searching and selecting available export bookings
 * @description Provides a searchable dropdown for available export bookings with detailed information
 * @param value - Currently selected booking ID
 * @param onValueChange - Callback when selection changes
 * @param placeholder - Placeholder text for the combobox
 * @param className - Additional CSS classes
 * @param disabled - Whether the combobox is disabled
 * @returns JSX element for the combobox
 */
export default function AvailableExportBookingsCombobox({
  value,
  onValueChange,
  placeholder = "Tìm kiếm lệnh lấy rỗng...",
  className,
  disabled = false
}: AvailableExportBookingsComboboxProps) {
  const [open, setOpen] = useState(false)
  const [bookings, setBookings] = useState<AvailableExportBooking[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fetch available export bookings
  useEffect(() => {
    const fetchBookings = async () => {
      setLoading(true)
      setError(null)
      
      try {
        const supabase = createClient()
        
        const { data, error } = await supabase
          .from('export_bookings')
          .select(`
            id,
            booking_number,
            required_container_type,
            pick_up_location,
            needed_by_datetime,
            status,
            trucking_company_org_id,
            shipping_line_org_id,
            container_type_id,
            depot_id,
            cargo_type_id,
            city_id,
            attached_documents,
            condition_images,
            created_at,
            shipping_line:organizations!shipping_line_org_id(
              id,
              name
            ),
            container_type:container_types(
              name,
              code
            ),
            depot:depots(
              name,
              address
            )
          `)
          .eq('status', 'AVAILABLE')
          .order('needed_by_datetime', { ascending: true })
          .limit(50) // Limit results for performance
        
        if (error) {
          throw error
        }
        
        setBookings(
          data 
            ? data.map(booking => ({
                ...booking,
                shipping_line: Array.isArray(booking.shipping_line) ? booking.shipping_line[0] : booking.shipping_line,
                container_type: Array.isArray(booking.container_type) ? booking.container_type[0] : booking.container_type,
                depot: Array.isArray(booking.depot) ? booking.depot[0] : booking.depot
              })).filter(booking => 
                // Ensure all required ExportBooking fields are present
                booking.id && 
                booking.booking_number && 
                booking.required_container_type && 
                booking.pick_up_location && 
                booking.needed_by_datetime && 
                booking.trucking_company_org_id && 
                booking.shipping_line_org_id && 
                booking.status && 
                booking.created_at &&
                // city_id can be null, so we just check it exists
                booking.hasOwnProperty('city_id')
              ) as unknown as AvailableExportBooking[]
            : []
        )
      } catch (err) {
        console.error('Error fetching export bookings:', err)
        setError('Không thể tải danh sách lệnh lấy rỗng')
      } finally {
        setLoading(false)
      }
    }

    if (open) {
      fetchBookings()
    }
  }, [open])

  const selectedBooking = bookings.find(booking => booking.id === value)

  const formatBookingDisplay = (booking: AvailableExportBooking) => {
    return `${booking.booking_number} - ${booking.container_type?.name || booking.required_container_type}`
  }

  const formatBookingDetails = (booking: AvailableExportBooking) => {
    const deadline = formatStoredDateTimeVN(booking.needed_by_datetime)
    return {
      location: booking.depot?.name || booking.pick_up_location,
      deadline,
      shippingLine: booking.shipping_line?.name || 'N/A'
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between",
            !value && "text-muted-foreground",
            className
          )}
          disabled={disabled}
        >
          <div className="flex items-center space-x-2 flex-1 min-w-0">
            <Package className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">
              {selectedBooking ? formatBookingDisplay(selectedBooking) : placeholder}
            </span>
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[400px] p-0" align="start">
        <Command>
          <CommandInput 
            placeholder="Tìm theo số booking hoặc địa điểm..." 
            className="h-9"
          />
          <CommandList>
            {loading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ) : error ? (
              <div className="p-4 text-center text-sm text-red-600">
                {error}
              </div>
            ) : bookings.length === 0 ? (
              <CommandEmpty>
                <div className="text-center py-4">
                  <Search className="h-8 w-8 mx-auto text-gray-400 mb-2" />
                  <p className="text-sm text-gray-600">Không tìm thấy lệnh lấy rỗng nào</p>
                  <p className="text-xs text-gray-500 mt-1">Thử tìm kiếm với từ khóa khác</p>
                </div>
              </CommandEmpty>
            ) : (
              <CommandGroup>
                {bookings.map((booking) => {
                  const details = formatBookingDetails(booking)
                  const isSelected = value === booking.id
                  
                  return (
                    <CommandItem
                      key={booking.id}
                      value={`${booking.booking_number} ${booking.pick_up_location} ${booking.container_type?.name || booking.required_container_type}`}
                      onSelect={() => {
                        onValueChange(isSelected ? undefined : booking.id)
                        setOpen(false)
                      }}
                      className="p-3 cursor-pointer"
                    >
                      <div className="flex items-center space-x-3 w-full">
                        <Check
                          className={cn(
                            "h-4 w-4 flex-shrink-0",
                            isSelected ? "opacity-100" : "opacity-0"
                          )}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-medium text-sm truncate">
                              {booking.booking_number}
                            </span>
                            <Badge variant="outline" className="text-xs ml-2 flex-shrink-0">
                              {booking.container_type?.code || booking.required_container_type}
                            </Badge>
                          </div>
                          
                          <div className="space-y-1">
                            <div className="flex items-center text-xs text-gray-600">
                              <MapPin className="h-3 w-3 mr-1 flex-shrink-0" />
                              <span className="truncate">{details.location}</span>
                            </div>
                            
                            <div className="flex items-center justify-between text-xs text-gray-500">
                              <div className="flex items-center">
                                <Clock className="h-3 w-3 mr-1 flex-shrink-0" />
                                <span>Hạn: {details.deadline}</span>
                              </div>
                              <span className="truncate ml-2">{details.shippingLine}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}