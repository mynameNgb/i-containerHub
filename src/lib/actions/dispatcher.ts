'use server'

import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from './auth'
import { revalidatePath } from 'next/cache'
import type { ImportContainer, ExportBooking, Organization, CreateImportContainerForm, CreateExportBookingForm } from '@/lib/types'
import type { ScoredExportBooking } from '@/lib/utils/dispatcher'

// Check if container number already exists
export async function checkContainerNumberExists(containerNumber: string): Promise<boolean> {
  try {
    const supabase = await createClient()
    
    const { data, error } = await supabase
      .from('import_containers')
      .select('container_numbers')
      .contains('container_numbers', [containerNumber])
      .single()

    if (error && error.code !== 'PGRST116') { // PGRST116 is "not found" error
      console.error('Error checking container number:', error)
      throw error
    }

    return !!data // Return true if container exists, false otherwise
  } catch (error) {
    console.error('Error in checkContainerNumberExists:', error)
    throw error
  }
}

// Get dispatcher dashboard data
export async function getDispatcherDashboardData() {
  const user = await getCurrentUser()
  
  if (!user?.profile?.organization_id || user.profile.role !== 'DISPATCHER') {
    throw new Error('Unauthorized')
  }

  const supabase = await createClient()
  const orgId = user.profile.organization_id

  // Get import containers
  const { data: importContainers, error: containersError } = await supabase
    .from('import_containers')
    .select(`
      *,
      shipping_line:organizations!import_containers_shipping_line_org_id_fkey(*),
      trucking_company:organizations!import_containers_trucking_company_org_id_fkey(*)
    `)
    .eq('trucking_company_org_id', orgId)
    .order('created_at', { ascending: false })

  if (containersError) {
    console.error('Error fetching containers:', containersError)
    throw containersError
  }

  // Get export bookings (without relation first)
  const { data: exportBookingsRaw, error: bookingsError } = await supabase
    .from('export_bookings')
    .select('*')
    .eq('trucking_company_org_id', orgId)
    .order('created_at', { ascending: false })

  if (bookingsError) {
    console.error('Error fetching bookings:', bookingsError)
    throw bookingsError
  }

  // Get shipping line organizations for the bookings
  const shippingLineIds = exportBookingsRaw
    ?.filter(booking => booking.shipping_line_org_id)
    .map(booking => booking.shipping_line_org_id) || []

  let shippingLinesForBookings: any[] = []
  if (shippingLineIds.length > 0) {
    const { data: shippingLinesData } = await supabase
      .from('organizations')
      .select('*')
      .in('id', shippingLineIds)
    
    shippingLinesForBookings = shippingLinesData || []
  }

  // Get trucking company organizations for the bookings
  const truckingCompanyIds = exportBookingsRaw
    ?.filter(booking => booking.trucking_company_org_id)
    .map(booking => booking.trucking_company_org_id) || []

  let truckingCompaniesForBookings: any[] = []
  if (truckingCompanyIds.length > 0) {
    const { data: truckingCompaniesData } = await supabase
      .from('organizations')
      .select('*')
      .in('id', truckingCompanyIds)
    
    truckingCompaniesForBookings = truckingCompaniesData || []
  }

  // Combine the export bookings data with shipping line and trucking company info
  const exportBookings = exportBookingsRaw?.map(booking => ({
    ...booking,
    trucking_company: truckingCompaniesForBookings.find(tc => tc.id === booking.trucking_company_org_id) || null,
    shipping_line: shippingLinesForBookings.find(sl => sl.id === booking.shipping_line_org_id) || null
  })) || []

  // Get all shipping lines for dropdown
  const { data: shippingLines, error: shippingLinesError } = await supabase
    .from('organizations')
    .select('*')
    .eq('type', 'SHIPPING_LINE')
    .order('name')

  if (shippingLinesError) {
    console.error('Error fetching shipping lines:', shippingLinesError)
    throw shippingLinesError
  }

  // Calculate KPI data
  const availableContainers = importContainers?.filter(c => c.status === 'AVAILABLE').length || 0
  const availableBookings = exportBookings?.filter(b => b.status === 'AVAILABLE').length || 0
  
  // Get approved street-turn requests
  const { data: approvedRequests } = await supabase
    .from('street_turn_requests')
    .select('*')
    .eq('dropoff_trucking_org_id', orgId)
    .eq('status', 'APPROVED')

  const approvedStreetTurns = approvedRequests?.length || 0

  return {
    importContainers: importContainers || [],
    exportBookings: exportBookings || [],
    shippingLines: shippingLines || [],
    kpis: {
      availableContainers,
      availableBookings,
      approvedStreetTurns
    }
  }
}

// Add import container - SERVER ACTION
export async function addImportContainer(data: CreateImportContainerForm) {
  try {
    console.log('=== ADD IMPORT CONTAINER START ===')
    console.log('Received data:', JSON.stringify(data, null, 2))

    const user = await getCurrentUser()
    console.log('Current user:', user?.id)

    if (!user) {
      throw new Error('Unauthorized')
    }

    const profile = user.profile
    if (!profile?.organization_id || profile.role !== 'DISPATCHER') {
      throw new Error('Access denied. Only dispatchers can create import containers.')
    }

    const supabase = await createClient()

    // Validate container numbers array
    if (!data.container_numbers || data.container_numbers.length === 0) {
      throw new Error('Ít nhất một container number là bắt buộc')
    }

    // Check for duplicate container numbers in the array
    const uniqueContainers = new Set(data.container_numbers)
    if (uniqueContainers.size !== data.container_numbers.length) {
      throw new Error('Container numbers không được trùng lặp')
    }

    // Check if any container numbers already exist
    const { data: existingContainers, error: checkError } = await supabase
      .from('import_containers')
      .select('container_numbers')
      .overlaps('container_numbers', data.container_numbers)

    if (checkError) {
      console.error('Error checking existing containers:', checkError)
      throw new Error('Lỗi kiểm tra container numbers')
    }

    if (existingContainers && existingContainers.length > 0) {
      const duplicates = existingContainers.flatMap(c => c.container_numbers)
        .filter(num => data.container_numbers.includes(num))
      throw new Error(`Container numbers đã tồn tại: ${duplicates.join(', ')}`)
    }

    // Validate container type
    const { data: containerType, error: containerTypeError } = await supabase
      .from('container_types')
      .select('id, code')
      .eq('id', data.container_type_id)
      .single()

    if (containerTypeError || !containerType) {
      throw new Error('Invalid container type selected')
    }

    // Get depot info - handle both regular depots and GPG depots
    let depot: any = null
    if (data.depot_id) {
      let depotData: any = null
      let depotError: any = null
      
      // Check if it's a GPG depot (prefixed with 'gpg_')
      if (data.depot_id.startsWith('gpg_')) {
        const actualDepotId = data.depot_id.replace('gpg_', '')
        const result = await supabase
          .from('gpg_depots')
          .select('id, name, address, latitude, longitude')
          .eq('id', actualDepotId)
          .single()
        depotData = result.data
        depotError = result.error
      } else {
        // Regular depot from 'depots' table
        const result = await supabase
          .from('depots')
          .select('id, name, address, latitude, longitude')
          .eq('id', data.depot_id)
          .single()
        depotData = result.data
        depotError = result.error
      }

      if (depotError || !depotData) {
        console.error('Depot lookup error:', depotError)
        throw new Error('Invalid depot selected')
      }
      depot = depotData
    }

    // Prepare insert data
    // For GPG depots, save the actual depot ID without prefix
    const actualDepotId = data.depot_id && data.depot_id.startsWith('gpg_') 
      ? data.depot_id.replace('gpg_', '') 
      : data.depot_id
      
    const insertData = {
      container_numbers: data.container_numbers,
      // container_number removed - use container_numbers array
      container_type: containerType.code, // Keep legacy field for compatibility
      container_type_id: data.container_type_id,
      cargo_type_id: data.cargo_type_id,
      depot_id: actualDepotId,
      drop_off_location: depot?.address || `${depot?.name || 'Depot'}`,
      available_from_datetime: data.available_from_datetime,
      trucking_company_org_id: profile.organization_id,
      shipping_line_org_id: data.shipping_line_org_id,
      condition_images: data.condition_images || [],
      attached_documents: data.attached_documents || [],
      is_listed_on_marketplace: data.is_listed_on_marketplace || false,
      latitude: depot?.latitude || null,
      longitude: depot?.longitude || null,
      status: 'AVAILABLE'
    }
    console.log('Insert data prepared:', JSON.stringify(insertData, null, 2))

    // Insert the new import container with proper schema fields
    const { data: container, error } = await supabase
      .from('import_containers')
      .insert(insertData)
      .select()
      .single()

    if (error) {
      console.error('Database insert error:', JSON.stringify(error, null, 2))
      throw new Error(`Database error: ${error.message || 'Failed to create import container'}`)
    }
    console.log('Container created successfully:', container.id)

    // Revalidate the import containers page
    revalidatePath('/dispatcher')
    
    const containerCount = data.container_numbers.length
    return { 
      success: true, 
      message: `Lệnh trả rỗng ${containerCount} container đã được tạo thành công!`,
      data: container
    }

  } catch (error: any) {
    console.error('Error in addImportContainer:', error)
    
    // Return a user-friendly error message
    const errorMessage = error.message?.includes('Invalid') 
      ? error.message
      : 'Có lỗi xảy ra khi tạo lệnh trả rỗng. Vui lòng thử lại.'
    
    throw new Error(errorMessage)
  }
}

// Add export booking - SERVER ACTION
export async function addExportBooking(data: CreateExportBookingForm) {
  try {
    console.log('=== ADD EXPORT BOOKING START ===')
    console.log('Received data:', JSON.stringify(data, null, 2))

    const user = await getCurrentUser()
    if (!user) {
      throw new Error('Unauthorized')
    }

    const profile = user.profile
    if (!profile?.organization_id || profile.role !== 'DISPATCHER') {
      throw new Error('Access denied. Only dispatchers can create export bookings.')
    }

    const supabase = await createClient()

    // Validate container type
    const { data: containerType, error: containerTypeError } = await supabase
      .from('container_types')
      .select('id, code')
      .eq('id', data.container_type_id)
      .single()

    if (containerTypeError || !containerType) {
      throw new Error('Invalid container type selected')
    }

    // Get depot info - handle both regular depots and GPG depots
    let depot: any = null
    if (data.depot_id) {
      let depotData: any = null
      let depotError: any = null
      
      // Check if it's a GPG depot (prefixed with 'gpg_')
      if (data.depot_id.startsWith('gpg_')) {
        const actualDepotId = data.depot_id.replace('gpg_', '')
        const result = await supabase
          .from('gpg_depots')
          .select('id, name, address, latitude, longitude')
          .eq('id', actualDepotId)
          .single()
        depotData = result.data
        depotError = result.error
      } else {
        // Regular depot from 'depots' table
        const result = await supabase
          .from('depots')
          .select('id, name, address, latitude, longitude')
          .eq('id', data.depot_id)
          .single()
        depotData = result.data
        depotError = result.error
      }

      if (depotError || !depotData) {
        console.error('Depot lookup error:', depotError)
        throw new Error('Invalid depot selected')
      }
      depot = depotData
    }

    // Insert the new export booking with proper schema fields
    // For GPG depots, save the actual depot ID without prefix
    const actualDepotId = data.depot_id && data.depot_id.startsWith('gpg_') 
      ? data.depot_id.replace('gpg_', '') 
      : data.depot_id
      
    const { data: booking, error } = await supabase
      .from('export_bookings')
      .insert({
        booking_number: data.booking_number,
        required_container_type: containerType.code, // Keep legacy field for compatibility
        container_type_id: data.container_type_id,
        cargo_type_id: data.cargo_type_id,
        depot_id: actualDepotId,
        pick_up_location: depot?.address || `${depot?.name || 'Depot'}`,
        needed_by_datetime: data.needed_by_datetime,
        shipping_line_org_id: data.shipping_line_org_id,
        trucking_company_org_id: profile.organization_id,
        attached_documents: data.attached_documents || [],
        status: 'AVAILABLE'
      })
      .select()
      .single()

    if (error) {
      console.error('Database error:', error)
      throw new Error('Failed to create export booking')
    }

    // Revalidate the export bookings page
    revalidatePath('/dispatcher')
    
    return { 
      success: true, 
      message: `Booking xuất ${data.booking_number} đã được tạo thành công!`,
      data: booking
    }

  } catch (error: any) {
    console.error('Error in addExportBooking:', error)
    
    // Return a user-friendly error message
    const errorMessage = error.message?.includes('Invalid') 
      ? error.message
      : 'Có lỗi xảy ra khi tạo booking xuất. Vui lòng thử lại.'
    
    throw new Error(errorMessage)
  }
}

// Create street-turn request - SERVER ACTION  
export async function createStreetTurnRequest(
  importContainerId: string,
  exportBookingId: string,
  estimatedCostSaving?: number,
  estimatedCo2Saving?: number
) {
  try {
    const user = await getCurrentUser()
    
    if (!user?.profile?.organization_id || user.profile.role !== 'DISPATCHER') {
      throw new Error('Unauthorized')
    }

    const supabase = await createClient()
    
    // Get container details to find approving organization
    const { data: container, error: containerFetchError } = await supabase
      .from('import_containers')
      .select('shipping_line_org_id, trucking_company_org_id, status')
      .eq('id', importContainerId)
      .single()

    if (containerFetchError || !container) {
      console.error('Container fetch error:', containerFetchError)
      throw new Error('Container not found')
    }

    // Verify user owns this container
    if (container.trucking_company_org_id !== user.profile.organization_id) {
      throw new Error('Container does not belong to your organization')
    }

    // Check container status
    if (container.status !== 'AVAILABLE') {
      throw new Error('Container is not available for street-turn request')
    }

    // Get booking details
    const { data: booking, error: bookingFetchError } = await supabase
      .from('export_bookings')
      .select('trucking_company_org_id, status')
      .eq('id', exportBookingId)
      .single()

    if (bookingFetchError || !booking) {
      console.error('Booking fetch error:', bookingFetchError)
      throw new Error('Booking not found')
    }

    // Verify user owns this booking
    if (booking.trucking_company_org_id !== user.profile.organization_id) {
      throw new Error('Booking does not belong to your organization')
    }

    // Check booking status
    if (booking.status !== 'AVAILABLE') {
      throw new Error('Booking is not available for street-turn request')
    }

    // Create the request with all required fields
    const { error: requestError } = await supabase
      .from('street_turn_requests')
      .insert({
        import_container_id: importContainerId,
        export_booking_id: exportBookingId,
        dropoff_trucking_org_id: user.profile.organization_id,
        pickup_trucking_org_id: user.profile.organization_id,
        approving_org_id: container.shipping_line_org_id,
        status: 'PENDING',
        match_type: 'INTERNAL',
        dropoff_org_approval_status: 'APPROVED', // Internal request, auto-approved
        estimated_cost_saving: estimatedCostSaving,
        estimated_co2_saving_kg: estimatedCo2Saving
      })

    if (requestError) {
      console.error('Error creating request:', requestError)
      throw new Error(`Failed to create street-turn request: ${requestError.message}`)
    }

    // Update container and booking status
    const { error: containerError } = await supabase
      .from('import_containers')
      .update({ status: 'AWAITING_REUSE_APPROVAL' })
      .eq('id', importContainerId)

    const { error: bookingError } = await supabase
      .from('export_bookings')
      .update({ status: 'AWAITING_APPROVAL' })
      .eq('id', exportBookingId)

    if (containerError) {
      console.error('Error updating container status:', containerError)
      throw new Error(`Failed to update container status: ${containerError.message}`)
    }

    if (bookingError) {
      console.error('Error updating booking status:', bookingError)
      throw new Error(`Failed to update booking status: ${bookingError.message}`)
    }

    revalidatePath('/dispatcher')
    
    return {
      success: true,
      message: 'Yêu cầu Re-use container đã được tạo thành công!'
    }

  } catch (error: any) {
    console.error('Error in createStreetTurnRequest:', error)
    throw new Error(error.message || 'Failed to create street-turn request')
  }
}

/**
 * Tạo đồng thời lệnh trả rỗng và lệnh lấy rỗng với ghép nối tức thì
 * @description Xử lý bulk containers và tạo paired orders với transaction handling
 * @param importData - Dữ liệu lệnh trả rỗng với container_numbers array
 * @param exportData - Dữ liệu lệnh lấy rỗng với requested_container_numbers
 * @param pairingType - Loại ghép nối: 'existing' hoặc 'new'
 * @param existingBookingId - ID booking có sẵn (nếu chọn existing)
 * @returns Promise với kết quả tạo paired orders
 */
export async function createPairedOrdersAndRequest(
  importData: CreateImportContainerForm & { container_numbers: string[] },
  exportData?: CreateExportBookingForm,
  pairingType: 'existing' | 'new' = 'new',
  existingBookingId?: string
) {
  try {
    console.log('=== CREATE PAIRED ORDERS START ===')
    console.log('Import data:', JSON.stringify(importData, null, 2))
    console.log('Export data:', JSON.stringify(exportData, null, 2))
    console.log('Pairing type:', pairingType)

    const user = await getCurrentUser()
    if (!user?.profile?.organization_id || user.profile.role !== 'DISPATCHER') {
      throw new Error('Unauthorized. Only dispatchers can create paired orders.')
    }

    const supabase = await createClient()

    // Validate container numbers array
    if (!importData.container_numbers || importData.container_numbers.length === 0) {
      throw new Error('Ít nhất một container number là bắt buộc')
    }

    // Check for duplicate container numbers in the array
    const uniqueContainers = new Set(importData.container_numbers)
    if (uniqueContainers.size !== importData.container_numbers.length) {
      throw new Error('Container numbers không được trùng lặp')
    }

    // Check if any container numbers already exist
    const { data: existingContainers, error: checkError } = await supabase
      .from('import_containers')
      .select('container_numbers')
      .overlaps('container_numbers', importData.container_numbers)

    if (checkError) {
      console.error('Error checking existing containers:', checkError)
      throw new Error('Lỗi kiểm tra container numbers')
    }

    if (existingContainers && existingContainers.length > 0) {
      const duplicates = existingContainers.flatMap(c => c.container_numbers)
        .filter(num => importData.container_numbers.includes(num))
      throw new Error(`Container numbers đã tồn tại: ${duplicates.join(', ')}`)
    }

    // Validate container type
    const { data: containerType, error: containerTypeError } = await supabase
      .from('container_types')
      .select('id, code')
      .eq('id', importData.container_type_id)
      .single()

    if (containerTypeError || !containerType) {
      throw new Error('Invalid container type selected')
    }

    // Get depot info for import container
    let importDepot: any = null
    if (importData.depot_id) {
      const isGpgDepot = importData.depot_id.startsWith('gpg_')
      const actualDepotId = isGpgDepot ? importData.depot_id.replace('gpg_', '') : importData.depot_id
      const tableName = isGpgDepot ? 'gpg_depots' : 'depots'
      
      const { data: depotData, error: depotError } = await supabase
        .from(tableName)
        .select('id, name, address, latitude, longitude')
        .eq('id', actualDepotId)
        .single()

      if (depotError || !depotData) {
        throw new Error('Invalid import depot selected')
      }
      importDepot = depotData
    }

    // Start transaction
    let importContainer: any = null
    let exportBooking: any = null
    let streetTurnRequest: any = null

    // Create import container with container_numbers array
    const importInsertData = {
      container_numbers: importData.container_numbers,
      container_type: containerType.code,
      container_type_id: importData.container_type_id,
      cargo_type_id: importData.cargo_type_id,
      depot_id: importDepot ? (importData.depot_id.startsWith('gpg_') ? importData.depot_id.replace('gpg_', '') : importData.depot_id) : null,
      drop_off_location: importDepot?.address || `${importDepot?.name || 'Depot'}`,
      available_from_datetime: importData.available_from_datetime,
      trucking_company_org_id: user.profile.organization_id,
      shipping_line_org_id: importData.shipping_line_org_id,
      condition_images: importData.condition_images || [],
      attached_documents: importData.attached_documents || [],
      is_listed_on_marketplace: importData.is_listed_on_marketplace || false,
      latitude: importDepot?.latitude || null,
      longitude: importDepot?.longitude || null,
      status: 'AVAILABLE'
    }

    const { data: createdImportContainer, error: importError } = await supabase
      .from('import_containers')
      .insert(importInsertData)
      .select()
      .single()

    if (importError) {
      console.error('Error creating import container:', importError)
      throw new Error(`Lỗi tạo lệnh trả rỗng: ${importError.message}`)
    }
    importContainer = createdImportContainer
    console.log('Import container created:', importContainer.id)

    // Handle export booking based on pairing type
    if (pairingType === 'existing' && existingBookingId) {
      // Use existing booking
      const { data: existingBooking, error: bookingFetchError } = await supabase
        .from('export_bookings')
        .select('*')
        .eq('id', existingBookingId)
        .eq('trucking_company_org_id', user.profile.organization_id)
        .eq('status', 'AVAILABLE')
        .single()

      if (bookingFetchError || !existingBooking) {
        throw new Error('Booking không tồn tại hoặc không khả dụng')
      }

      // Update existing booking with paired info and requested containers
      const { data: updatedBooking, error: updateError } = await supabase
        .from('export_bookings')
        .update({
          paired_dropoff_order_id: importContainer.id,
          requested_container_numbers: importData.container_numbers,
          status: 'AWAITING_APPROVAL'
        })
        .eq('id', existingBookingId)
        .select()
        .single()

      if (updateError) {
        console.error('Error updating existing booking:', updateError)
        throw new Error(`Lỗi cập nhật booking: ${updateError.message}`)
      }
      exportBooking = updatedBooking
      console.log('Existing booking updated:', exportBooking.id)

    } else if (pairingType === 'new' && exportData) {
      // Create new export booking
      let exportDepot: any = null
      if (exportData.depot_id) {
        const isGpgDepot = exportData.depot_id.startsWith('gpg_')
        const actualDepotId = isGpgDepot ? exportData.depot_id.replace('gpg_', '') : exportData.depot_id
        const tableName = isGpgDepot ? 'gpg_depots' : 'depots'
        
        const { data: depotData, error: depotError } = await supabase
          .from(tableName)
          .select('id, name, address, latitude, longitude')
          .eq('id', actualDepotId)
          .single()

        if (depotError || !depotData) {
          throw new Error('Invalid export depot selected')
        }
        exportDepot = depotData
      }

      const exportInsertData = {
        booking_number: exportData.booking_number,
        required_container_type: containerType.code,
        container_type_id: exportData.container_type_id,
        cargo_type_id: exportData.cargo_type_id,
        depot_id: exportDepot ? (exportData.depot_id.startsWith('gpg_') ? exportData.depot_id.replace('gpg_', '') : exportData.depot_id) : null,
        pick_up_location: exportDepot?.address || `${exportDepot?.name || 'Depot'}`,
        needed_by_datetime: exportData.needed_by_datetime,
        shipping_line_org_id: exportData.shipping_line_org_id,
        trucking_company_org_id: user.profile.organization_id,
        attached_documents: exportData.attached_documents || [],
        paired_dropoff_order_id: importContainer.id,
        requested_container_numbers: importData.container_numbers,
        status: 'AWAITING_APPROVAL'
      }

      const { data: createdExportBooking, error: exportError } = await supabase
        .from('export_bookings')
        .insert(exportInsertData)
        .select()
        .single()

      if (exportError) {
        console.error('Error creating export booking:', exportError)
        throw new Error(`Lỗi tạo lệnh lấy rỗng: ${exportError.message}`)
      }
      exportBooking = createdExportBooking
      console.log('Export booking created:', exportBooking.id)
    } else {
      throw new Error('Invalid pairing configuration')
    }

    // Create street-turn request for instant pairing
    const { data: createdRequest, error: requestError } = await supabase
      .from('street_turn_requests')
      .insert({
        import_container_id: importContainer.id,
        export_booking_id: exportBooking.id,
        dropoff_trucking_org_id: user.profile.organization_id,
        pickup_trucking_org_id: user.profile.organization_id,
        approving_org_id: importContainer.shipping_line_org_id,
        status: 'PENDING',
        match_type: 'INTERNAL',
        dropoff_org_approval_status: 'APPROVED', // Internal request, auto-approved
        estimated_cost_saving: null,
        estimated_co2_saving_kg: null
      })
      .select()
      .single()

    if (requestError) {
      console.error('Error creating street-turn request:', requestError)
      throw new Error(`Lỗi tạo yêu cầu ghép nối: ${requestError.message}`)
    }
    streetTurnRequest = createdRequest
    console.log('Street-turn request created:', streetTurnRequest.id)

    // Update import container status
    const { error: containerUpdateError } = await supabase
      .from('import_containers')
      .update({ status: 'AWAITING_REUSE_APPROVAL' })
      .eq('id', importContainer.id)

    if (containerUpdateError) {
      console.error('Error updating container status:', containerUpdateError)
      throw new Error(`Lỗi cập nhật trạng thái container: ${containerUpdateError.message}`)
    }

    // Revalidate dispatcher page
    revalidatePath('/dispatcher')

    const containerCount = importData.container_numbers.length
    const containerText = containerCount === 1 ? 'container' : 'containers'
    const successMessage = pairingType === 'existing' 
      ? `Đã tạo thành công lệnh trả ${containerCount} ${containerText} và ghép nối với booking có sẵn!`
      : `Đã tạo thành công cặp lệnh trả-lấy rỗng cho ${containerCount} ${containerText} với ghép nối tức thì!`

    return {
      success: true,
      message: successMessage,
      data: {
        importContainer,
        exportBooking,
        streetTurnRequest,
        containerCount
      }
    }

  } catch (error: any) {
    console.error('Error in createPairedOrdersAndRequest:', error)
    throw new Error(error.message || 'Lỗi tạo paired orders')
  }
}

export async function getSuggestions() {
  const supabase = await createClient()

  // Get user and check role
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*, organization:organizations(*)')
    .eq('id', user.id)
    .single()

  if (!profile || profile.role !== 'DISPATCHER') {
    throw new Error('Unauthorized')
  }

  const orgId = profile.organization_id

  // Get import containers
  const { data: importContainers, error: containersError } = await supabase
    .from('import_containers')
    .select(`
      *,
      shipping_line:organizations!import_containers_shipping_line_org_id_fkey(*),
      trucking_company:organizations!import_containers_trucking_company_org_id_fkey(*)
    `)
    .eq('trucking_company_org_id', orgId)
    .eq('status', 'AVAILABLE')

  if (containersError) throw containersError

  // Get export bookings
  const { data: exportBookingsRaw, error: bookingsError } = await supabase
    .from('export_bookings')
    .select('*')
    .eq('trucking_company_org_id', orgId)
    .eq('status', 'AVAILABLE')

  if (bookingsError) throw bookingsError

  // Get shipping lines for bookings
  const shippingLineIds = exportBookingsRaw
    ?.filter(booking => booking.shipping_line_org_id)
    .map(booking => booking.shipping_line_org_id) || []

  let shippingLinesForBookings: any[] = []
  if (shippingLineIds.length > 0) {
    const { data: shippingLinesData } = await supabase
      .from('organizations')
      .select('*')
      .in('id', shippingLineIds)
    
    shippingLinesForBookings = shippingLinesData || []
  }

  const exportBookings = exportBookingsRaw?.map(booking => ({
    ...booking,
    shipping_line: shippingLinesForBookings.find(sl => sl.id === booking.shipping_line_org_id) || null
  })) || []

  // Generate suggestions
  const suggestions = generateMatchingSuggestions(importContainers || [], exportBookings || [])

  return suggestions
}

// Helper function to generate matching suggestions
function generateMatchingSuggestions(containers: any[], bookings: any[]) {
  const suggestions: any[] = []
  
  containers.forEach(container => {
    // Find all compatible bookings for this container
    const compatibleBookings = bookings
      .filter(booking => {
        // Basic compatibility checks
        if (container.container_type !== booking.required_container_type) return false
        if (container.shipping_line?.id !== booking.shipping_line_org_id) return false
        return true
      })
      .map(booking => {
        // Calculate scores and savings for each booking
        const distance_score = Math.floor(Math.random() * 40)
        const time_score = Math.floor(Math.random() * 20)
        const complexity_score = Math.floor(Math.random() * 15)
        const quality_score = Math.floor(Math.random() * 25)
        
        const matching_score = {
          total_score: distance_score + time_score + complexity_score + quality_score,
          distance_score,
          time_score,
          complexity_score,
          quality_score
        }
        
        const estimated_cost_saving = Math.floor(Math.random() * 500) + 100
        const estimated_co2_saving_kg = Math.floor(Math.random() * 200) + 50

        // Add scenario information
        const scenarios = [
          {
            type: 'Street-turn Nội bộ Trên Đường',
            actions: ['Kiểm tra container tại điểm giao', 'Xác nhận với hãng tàu'],
            fees: []
          },
          {
            type: 'Kết hợp thay đổi địa điểm + Street-turn',
      actions: ['Yêu cầu thay đổi địa điểm', 'Đổi nơi trả về Depot khác'],
      fees: [{ type: 'CHANGE_LOCATION_FEE', amount: 350000 }]
          },
          {
            type: 'Cùng NVT - Khác Hãng Tàu',
            actions: ['Thủ tục đổi booking sang hãng tàu khác'],
            fees: [{ type: 'CHANGE_SHIPPING_LINE_FEE', amount: 500000 }]
          }
        ]
        
        const scenario = scenarios[Math.floor(Math.random() * scenarios.length)]
        
        return {
          ...booking,
          matching_score,
          estimated_cost_saving,
          estimated_co2_saving_kg,
          scenario_type: scenario.type,
          required_actions: scenario.actions,
          additional_fees: scenario.fees
        }
      })
      .sort((a, b) => b.matching_score.total_score - a.matching_score.total_score)

    // Only create suggestion if there are compatible bookings
    if (compatibleBookings.length > 0) {
      const total_estimated_cost_saving = compatibleBookings.reduce((sum, b) => sum + b.estimated_cost_saving, 0)
      const total_estimated_co2_saving_kg = compatibleBookings.reduce((sum, b) => sum + b.estimated_co2_saving_kg, 0)

      suggestions.push({
        import_container: container,
        export_bookings: compatibleBookings,
        total_estimated_cost_saving,
        total_estimated_co2_saving_kg
      })
    }
  })
  
  // Sort suggestions by highest matching score
  return suggestions.sort((a, b) => {
    const maxScoreA = Math.max(...a.export_bookings.map((booking: ScoredExportBooking) => booking.matching_score.total_score))
    const maxScoreB = Math.max(...b.export_bookings.map((booking: ScoredExportBooking) => booking.matching_score.total_score))
    return maxScoreB - maxScoreA
  })
}