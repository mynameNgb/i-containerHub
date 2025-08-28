import { Suspense } from 'react'
import { RequestTable } from '@/components/admin/RequestTable'
import { PendingRequestsList } from '@/components/admin/PendingRequestsList'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Admin page for managing pending COD and Street-turn requests
 * @description Displays all requests with PENDING status that require admin approval
 * @returns JSX element for the pending requests page
 */
export default function PendingRequestsPage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Lệnh Chờ Duyệt</h1>
        <p className="text-gray-600 mt-1">
          Quản lý các yêu cầu COD và Street-turn đang chờ phê duyệt
        </p>
      </div>

      <Suspense fallback={<RequestTableSkeleton />}>
        <RequestTable>
          <PendingRequestsList />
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