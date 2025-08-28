'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { CheckCircle, XCircle, Eye, Truck, Package } from 'lucide-react'
import { format } from 'date-fns'
import { vi } from 'date-fns/locale'

// Mock data - replace with actual data fetching
const mockPendingRequests: PendingRequest[] = [
  {
    id: '1',
    type: 'COD' as const,
    containerNumber: 'ABCD1234567',
    company: 'Công ty TNHH ABC',
    requestDate: new Date('2024-01-15'),
    amount: 5000000,
    status: 'PENDING' as const
  },
  {
    id: '2',
    type: 'STREET_TURN' as const,
    containerNumber: 'EFGH7890123',
    company: 'Công ty XYZ',
    requestDate: new Date('2024-01-14'),
    amount: 3000000,
    status: 'PENDING' as const
  }
]

interface PendingRequest {
  id: string
  type: 'COD' | 'STREET_TURN'
  containerNumber: string
  company: string
  requestDate: Date
  amount: number
  status: string
}

/**
 * Component for displaying pending requests that require admin approval
 * @description Shows a table of pending COD and Street-turn requests with approve/reject actions
 * @returns JSX element for the pending requests list
 */
export function PendingRequestsList() {
  const [requests] = useState<PendingRequest[]>(mockPendingRequests)
  const [selectedRequest, setSelectedRequest] = useState<PendingRequest | null>(null)
  const [actionType, setActionType] = useState<'approve' | 'reject' | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  /**
   * Handle approve request action
   * @description Approves the selected request
   * @param request - The request to approve
   */
  const handleApprove = (request: PendingRequest) => {
    setSelectedRequest(request)
    setActionType('approve')
  }

  /**
   * Handle reject request action
   * @description Opens reject dialog for the selected request
   * @param request - The request to reject
   */
  const handleReject = (request: PendingRequest) => {
    setSelectedRequest(request)
    setActionType('reject')
    setRejectReason('')
  }

  /**
   * Confirm the action (approve or reject)
   * @description Processes the approval or rejection of the request
   */
  const confirmAction = async () => {
    if (!selectedRequest || !actionType) return

    setIsLoading(true)
    try {
      // TODO: Implement actual API calls
      if (actionType === 'approve') {
        console.log('Approving request:', selectedRequest.id)
        // await approveRequest(selectedRequest.id)
      } else {
        console.log('Rejecting request:', selectedRequest.id, 'Reason:', rejectReason)
        // await rejectRequest(selectedRequest.id, rejectReason)
      }
      
      // Close dialog and reset state
      setSelectedRequest(null)
      setActionType(null)
      setRejectReason('')
    } catch (error) {
      console.error('Error processing request:', error)
    } finally {
      setIsLoading(false)
    }
  }

  /**
   * Cancel the current action
   * @description Closes the dialog and resets state
   */
  const cancelAction = () => {
    setSelectedRequest(null)
    setActionType(null)
    setRejectReason('')
  }

  /**
   * Format currency amount
   * @description Formats number to Vietnamese currency format
   * @param amount - The amount to format
   * @returns Formatted currency string
   */
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND'
    }).format(amount)
  }

  return (
    <>
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Loại</TableHead>
              <TableHead>Mã Container</TableHead>
              <TableHead>Công ty</TableHead>
              <TableHead>Ngày yêu cầu</TableHead>
              <TableHead>Số tiền</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                  Không có yêu cầu nào đang chờ duyệt
                </TableCell>
              </TableRow>
            ) : (
              requests.map((request) => (
                <TableRow key={request.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {request.type === 'COD' ? (
                        <Package className="h-4 w-4 text-blue-600" />
                      ) : (
                        <Truck className="h-4 w-4 text-green-600" />
                      )}
                      <Badge variant={request.type === 'COD' ? 'default' : 'secondary'}>
                        {request.type === 'COD' ? 'COD' : 'Street-turn'}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono">{request.containerNumber}</TableCell>
                  <TableCell>{request.company}</TableCell>
                  <TableCell>
                    {format(request.requestDate, 'dd/MM/yyyy', { locale: vi })}
                  </TableCell>
                  <TableCell>{formatCurrency(request.amount)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-yellow-600 border-yellow-600">
                      Chờ duyệt
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-green-600 hover:text-green-700"
                        onClick={() => handleApprove(request)}
                      >
                        <CheckCircle className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => handleReject(request)}
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={!!selectedRequest && !!actionType} onOpenChange={cancelAction}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === 'approve' ? 'Phê duyệt yêu cầu' : 'Từ chối yêu cầu'}
            </DialogTitle>
            <DialogDescription>
              {actionType === 'approve'
                ? `Bạn có chắc chắn muốn phê duyệt yêu cầu ${selectedRequest?.type} cho container ${selectedRequest?.containerNumber}?`
                : `Vui lòng nhập lý do từ chối yêu cầu ${selectedRequest?.type} cho container ${selectedRequest?.containerNumber}.`}
            </DialogDescription>
          </DialogHeader>

          {actionType === 'reject' && (
            <div className="py-4">
              <Textarea
                placeholder="Nhập lý do từ chối..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="min-h-[100px]"
              />
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={cancelAction} disabled={isLoading}>
              Hủy
            </Button>
            <Button
              onClick={confirmAction}
              disabled={isLoading || (actionType === 'reject' && !rejectReason.trim())}
              className={actionType === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}
            >
              {isLoading ? 'Đang xử lý...' : (actionType === 'approve' ? 'Phê duyệt' : 'Từ chối')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}