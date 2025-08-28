import { Suspense } from 'react'
import { RequestTable } from '@/components/admin/RequestTable'
import { RejectedRequestsList } from '@/components/admin/RejectedRequestsList'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Admin page for viewing rejected COD and Street-turn requests
 * @description Displays all requests with DECLINED/CANCELLED/EXPIRED status
 * @returns JSX element for the rejected requests page
 */
export default function RejectedRequestsPage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Lệnh Đã Từ chối</h1>
        <p className="text-gray-600 mt-1">
          Xem các yêu cầu COD và Street-turn đã bị từ chối hoặc hủy bỏ
        </p>
      </div>

      <Suspense fallback={<RequestTableSkeleton />}>
        <RequestTable>
          <RejectedRequestsList />
        </RequestTable>
      </Suspense>
    </div>
  )
}

/**
 * Loading skeleton for the request table
 * @description Shows loading state while data is being fetched
 * @returns JSX element for loading skeleton
 */
function RequestTableSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <Skeleton className="h-8 w-48" />
        <div className="flex space-x-2">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-32" />
        </div>
      </div>
      <div className="border rounded-lg">
        <div className="p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}