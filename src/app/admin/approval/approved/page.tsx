import { Suspense } from 'react'
import { RequestTable } from '@/components/admin/RequestTable'
import { ApprovedRequestsList } from '@/components/admin/ApprovedRequestsList'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Admin page for viewing approved COD and Street-turn requests
 * @description Displays all requests with APPROVED/PAID/COMPLETED status
 * @returns JSX element for the approved requests page
 */
export default function ApprovedRequestsPage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Lệnh Đã Duyệt</h1>
        <p className="text-gray-600 mt-1">
          Xem các yêu cầu COD và Street-turn đã được phê duyệt
        </p>
      </div>

      <Suspense fallback={<RequestTableSkeleton />}>
        <RequestTable>
          <ApprovedRequestsList />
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