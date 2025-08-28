'use server'

import { createClient } from '@/lib/supabase/server'
import type { MatchSuggestion, MatchingScore, ExportBookingWithScore } from '@/components/dispatcher/types'
import type { ExportBooking } from '@/lib/types'
import type { ImportContainer } from '@/lib/types/container'

interface MatchingFilters {
  maxDistanceKm?: number
  maxTimeHours?: number
  minScore?: number
  containerType?: string
  shippingLineId?: string
}

/**
 * Tính toán điểm số matching theo Algorithm v2.0
 * @param dropOffContainer Container giao trả
 * @param pickupBooking Lệnh lấy rỗng
 * @param distanceKm Khoảng cách (km)
 * @param timeGapHours Khoảng cách thời gian (giờ)
 */
function calculateMatchScore(
  dropOffContainer: ImportContainer,
  pickupBooking: ExportBooking,
  distanceKm: number,
  timeGapHours: number
): MatchingScore {
  // 1. Operational Optimization Score (60 điểm)
  
  // Distance Score (40 điểm)
  const distanceScore = Math.max(0, Math.min(40, 40 * (1 - distanceKm / 100)))
  
  // Time Score (20 điểm)
  const timeScore = Math.max(0, Math.min(20, 20 * (1 - timeGapHours / 72)))
  
  // 2. Partner & Scenario Score (40 điểm)
  
  // Complexity Score (15 điểm)
  let complexityScore = 0
  const isSameCompany = dropOffContainer.trucking_company_org_id === pickupBooking.trucking_company_org_id
  const isSameCarrier = dropOffContainer.shipping_line_org_id === pickupBooking.shipping_line_org_id
  
  if (isSameCompany && isSameCarrier) {
    complexityScore = 15 // Ideal internal match
  } else if (isSameCompany) {
    complexityScore = 10 // Same company, different carrier
  } else if (isSameCarrier) {
    complexityScore = 8 // Same carrier, different company
  } else {
    complexityScore = 5 // Marketplace transaction
  }
  
  // Quality & Partner Score (25 điểm)
  // Container quality match (15 điểm)
  const qualityMatch = dropOffContainer.container_type === pickupBooking.required_container_type
  const qualityScore = qualityMatch ? 15 : 5 // Penalty for mismatch requiring VAS
  
  // Partner reputation (10 điểm) - Default to 8 for now
  const partnerScore = 8
  
  const totalScore = distanceScore + timeScore + complexityScore + qualityScore + partnerScore
  
  return {
    total_score: Math.min(100, totalScore),
    distance_score: distanceScore,
    time_score: timeScore,
    complexity_score: complexityScore,
    quality_score: qualityScore + partnerScore,
    partner_score: partnerScore
  }
}

/**
 * Xác định loại kịch bản dựa trên điểm số và đặc điểm
 */
function determineScenarioType(
  score: MatchingScore,
  dropOffContainer: ImportContainer,
  pickupBooking: ExportBooking,
  distanceKm: number,
  timeGapHours: number
): string {
  const isSameCompany = dropOffContainer.trucking_company_org_id === pickupBooking.trucking_company_org_id
  const isSameCarrier = dropOffContainer.shipping_line_org_id === pickupBooking.shipping_line_org_id
  const qualityMatch = dropOffContainer.container_type === pickupBooking.required_container_type
  
  if (score.total_score >= 85) {
    if (isSameCompany && isSameCarrier) {
      return distanceKm < 5 ? 'Street-turn Nội bộ Trên Đường' : 'Depot Turn Nội bộ'
    }
    return 'Street-turn Marketplace Tối ưu'
  }
  
  if (score.total_score >= 70) {
    if (!qualityMatch) {
      return 'Street-turn + VAS (Chất lượng)'
    }
    if (timeGapHours > 24) {
      return 'Street-turn + Thay đổi địa điểm (Thời gian)'
    }
    return 'Street-turn Marketplace Hiệu quả'
  }
  
  if (score.total_score >= 50) {
    return 'Street-turn Phức tạp (Cần tối ưu)'
  }
  
  return 'Street-turn Khó khăn (Cân nhắc)'
}

/**
 * Tính toán chi phí bổ sung và tiết kiệm cho bulk containers
 */
function calculateBulkAdditionalCosts(
  containerNumbers: string[],
  containerOrder: ImportContainer,
  booking: ExportBooking,
  distanceKm: number,
  timeGapHours: number
): {
  estimated_cost_saving: number
  estimated_co2_saving_kg: number
  additional_transport_cost: number
} {
  const containerCount = containerNumbers.length
  
  // Base transport cost per km
  const costPerKm = 2.5 // USD per km
  
  // Bulk efficiency: More containers = lower cost per container
  let efficiencyMultiplier = 1.0
  if (containerCount >= 5) {
    efficiencyMultiplier = 0.7 // 30% discount for 5+ containers
  } else if (containerCount >= 3) {
    efficiencyMultiplier = 0.8 // 20% discount for 3-4 containers
  } else if (containerCount >= 2) {
    efficiencyMultiplier = 0.9 // 10% discount for 2 containers
  }
  
  const additionalTransportCost = distanceKm * costPerKm * containerCount * efficiencyMultiplier
  
  // Estimated savings from street-turn vs empty repositioning (per container)
  const emptyRepositioningCostPerContainer = 150 // USD average
  const streetTurnCostPerContainer = (additionalTransportCost / containerCount) + 20 // handling fee
  const estimatedCostSavingPerContainer = Math.max(0, emptyRepositioningCostPerContainer - streetTurnCostPerContainer)
  const totalEstimatedCostSaving = estimatedCostSavingPerContainer * containerCount
  
  // CO2 savings (kg) - bulk efficiency bonus
  const co2PerKmEmpty = 0.8 // kg CO2 per km for empty truck
  const co2PerKmLoaded = 1.2 // kg CO2 per km for loaded truck
  const emptyTripCo2 = distanceKm * co2PerKmEmpty * containerCount
  const loadedTripCo2 = distanceKm * co2PerKmLoaded * efficiencyMultiplier // Bulk efficiency
  const estimatedCo2Saving = Math.max(0, emptyTripCo2 - (loadedTripCo2 * 0.7)) // 30% efficiency gain
  
  return {
    estimated_cost_saving: totalEstimatedCostSaving,
    estimated_co2_saving_kg: estimatedCo2Saving,
    additional_transport_cost: additionalTransportCost
  }
}

/**
 * Tính toán chi phí bổ sung và tiết kiệm (single container - backward compatibility)
 */
function calculateAdditionalCosts(
  container: ImportContainer,
  booking: ExportBooking,
  distanceKm: number,
  timeGapHours: number
): {
  estimated_cost_saving: number
  estimated_co2_saving_kg: number
  additional_transport_cost: number
} {
  // Use bulk calculation with container numbers array
  const containerNumbers = Array.isArray(container.container_numbers) 
    ? container.container_numbers 
    : [container.container_numbers].filter(Boolean)
  
  return calculateBulkAdditionalCosts(containerNumbers, container, booking, distanceKm, timeGapHours)
}

/**
 * Tính toán điểm matching cho bulk containers với export booking
 * @param containerNumbers Mảng container numbers
 * @param containerData Thông tin container (type, shipping line, etc.)
 * @param pickupBooking Lệnh lấy rỗng
 * @param distanceKm Khoảng cách (km)
 * @param timeGapHours Khoảng cách thời gian (giờ)
 */
function calculateBulkMatchScore(
  containerNumbers: string[],
  containerData: ImportContainer,
  pickupBooking: ExportBooking,
  distanceKm: number,
  timeGapHours: number
): MatchingScore {
  // Base score calculation (same as single container)
  const baseScore = calculateMatchScore(containerData, pickupBooking, distanceKm, timeGapHours)
  
  // Bulk bonus: More containers = higher efficiency
  const containerCount = containerNumbers.length
  let bulkBonus = 0
  
  if (containerCount >= 5) {
    bulkBonus = 10 // Significant bulk bonus
  } else if (containerCount >= 3) {
    bulkBonus = 5 // Medium bulk bonus
  } else if (containerCount >= 2) {
    bulkBonus = 2 // Small bulk bonus
  }
  
  // Check if booking can handle the requested container count
  const requestedContainers = pickupBooking.requested_container_numbers?.length || 1
  let capacityPenalty = 0
  
  if (containerCount > requestedContainers) {
    // Penalty for exceeding requested capacity
    capacityPenalty = Math.min(15, (containerCount - requestedContainers) * 3)
  }
  
  return {
    total_score: Math.min(100, Math.max(0, baseScore.total_score + bulkBonus - capacityPenalty)),
    distance_score: baseScore.distance_score,
    time_score: baseScore.time_score,
    complexity_score: baseScore.complexity_score + bulkBonus,
    quality_score: baseScore.quality_score - capacityPenalty,
    partner_score: baseScore.partner_score
  }
}

/**
 * Tạo gợi ý matching cho dispatcher với hỗ trợ bulk containers
 */
export async function generateMatchSuggestions(
  organizationId: string,
  filters: MatchingFilters = {}
): Promise<{ success: boolean; data?: MatchSuggestion[]; error?: string }> {
  try {
    const supabase = await createClient()
    
    // Lấy danh sách container giao trả (với container_numbers array)
    const { data: importContainers, error: importError } = await supabase
      .from('import_containers')
      .select(`
        *,
        shipping_line:organizations!shipping_line_org_id(id, name)
      `)
      .eq('trucking_company_org_id', organizationId)
      .eq('status', 'AVAILABLE')
      .eq('is_listed_on_marketplace', true)
    
    if (importError) throw importError
    
    // Lấy danh sách lệnh lấy rỗng
    const { data: exportBookings, error: exportError } = await supabase
      .from('export_bookings')
      .select('*')
      .eq('trucking_company_org_id', organizationId)
      .eq('status', 'AVAILABLE')
    
    if (exportError) throw exportError
    
    if (!importContainers?.length || !exportBookings?.length) {
      return { success: true, data: [] }
    }
    
    const suggestions: MatchSuggestion[] = []
    
    // Xử lý từng container order (có thể chứa nhiều containers)
    for (const containerOrder of importContainers) {
      const opportunities: ExportBookingWithScore[] = []
      
      // Ensure container_numbers is an array
      const containerNumbers = Array.isArray(containerOrder.container_numbers) 
        ? containerOrder.container_numbers 
        : [containerOrder.container_numbers].filter(Boolean)
      
      if (containerNumbers.length === 0) continue
      
      // Tìm các lệnh lấy rỗng phù hợp
      for (const booking of exportBookings) {
        // Hard filters
        if (filters.containerType && booking.required_container_type !== filters.containerType) {
          continue
        }
        
        if (filters.shippingLineId && booking.shipping_line_org_id !== filters.shippingLineId) {
          continue
        }
        
        // Basic compatibility check
        if (containerOrder.container_type !== booking.required_container_type) {
          continue
        }
        
        if (containerOrder.shipping_line_org_id !== booking.shipping_line_org_id) {
          continue
        }
        
        // Calculate distance (simplified - using coordinates if available)
        const distanceKm = Math.random() * 50 + 5 // Mock distance for now
        
        if (filters.maxDistanceKm && distanceKm > filters.maxDistanceKm) {
          continue
        }
        
        // Calculate time gap
        const containerTime = new Date(containerOrder.available_from_datetime)
        const bookingTime = new Date(booking.needed_by_datetime)
        const timeGapHours = Math.abs(bookingTime.getTime() - containerTime.getTime()) / (1000 * 60 * 60)
        
        if (filters.maxTimeHours && timeGapHours > filters.maxTimeHours) {
          continue
        }
        
        // Calculate bulk matching score
        const matchingScore = calculateBulkMatchScore(
          containerNumbers,
          containerOrder,
          booking,
          distanceKm,
          timeGapHours
        )
        
        if (filters.minScore && matchingScore.total_score < filters.minScore) {
          continue
        }
        
        // Determine scenario and costs (adjusted for bulk)
        const scenarioType = determineScenarioType(matchingScore, containerOrder, booking, distanceKm, timeGapHours)
        const costs = calculateBulkAdditionalCosts(containerNumbers, containerOrder, booking, distanceKm, timeGapHours)
        
        opportunities.push({
          ...booking,
          matching_score: matchingScore,
          scenario_type: scenarioType,
          ...costs
        })
      }
      
      // Sắp xếp theo điểm số giảm dần
      opportunities.sort((a, b) => b.matching_score.total_score - a.matching_score.total_score)
      
      if (opportunities.length > 0) {
        suggestions.push({
          import_container: {
            ...containerOrder,
            // Add container count info for display
            container_count: containerNumbers.length,
            container_numbers: containerNumbers
          },
          export_bookings: opportunities,
          total_estimated_cost_saving: opportunities.reduce((sum, opp) => sum + opp.estimated_cost_saving, 0),
          total_estimated_co2_saving_kg: opportunities.reduce((sum, opp) => sum + opp.estimated_co2_saving_kg, 0)
        })
      }
    }
    
    // Sắp xếp suggestions theo tổng tiết kiệm chi phí
    suggestions.sort((a, b) => b.total_estimated_cost_saving - a.total_estimated_cost_saving)
    
    return { success: true, data: suggestions }
    
  } catch (error: any) {
    console.error('Error generating match suggestions:', error)
    return { success: false, error: error.message }
  }
}