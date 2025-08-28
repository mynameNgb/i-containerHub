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
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Eye, Truck, Package, Calendar, User, DollarSign, AlertCircle } from 'lucide-react'
import { format } from 'date-fns'
import { vi } from 'date-fns/locale'

// Mock data - replace with actual data fetching
const mockRejectedRequests: RejectedRequest[] = [
  {
    id: '1',
    type: 'COD' as const,
    containerNumber: 'ABCD1234567',
    company: 'Công ty TNHH ABC',
    requestDate: new Date('2024-01-10'),
    rejectedDate: new Date('2024-01-12'),
    rejectedBy: 'Admin User',
    amount: 5000000,
    status: 'DECLINED' as const,
    rejectionReason: 'Thông tin container không chính xác'
  },
  {
    id: '2',
    type: 'STREET_TURN' as const,
    containerNumber: 'EFGH7890123',
    company: 'Công ty XYZ',
    requestDate: new Date('2024-01-08'),
    rejectedDate: new Date('2024-01-10'),
    rejectedBy: 'Admin User',
    amount: 3000000,
    status: 'CANCELLED' as const,
    rejectionReason: 'Yêu cầu bị hủy bởi khách hàng'
  },
  {
    id: '3',
    type: 'COD' as const,
    containerNumber: 'IJKL4567890',
    company: 'Công ty DEF',
    requestDate: new Date('2024-01-05'),
    rejectedDate: new Date('2024-01-07'),
    rejectedBy: 'System',
    amount: 7500000,
    status: 'EXPIRED' as const,
    rejectionReason: 'Yêu cầu đã hết hạn xử lý'
  }
]

interface RejectedRequest {
  id: string
  type: 'COD' | 'STREET_TURN'
  containerNumber: string
  company: string
  requestDate: Date
  rejectedDate: Date
  rejectedBy: string
  amount: number
  status: 'DECLINED' | 'CANCELLED' | 'EXPIRED'
  rejectionReason: string
}

/**
 * Component for displaying rejected requests
 * @description Shows a table of rejected COD and Street-turn requests with view details action
 * @returns JSX element for the rejected requests list
 */
export function RejectedRequestsList() {
  const [requests] = useState<RejectedRequest[]>(mockRejectedRequests)
  const [selectedRequest, setSelectedRequest] = useState<RejectedRequest | null>(null)

  /**
   * Handle view request details
   * @description Opens detail dialog for the selected request
   * @param request - The request to view
   */
  const handleViewDetails = (request: RejectedRequest) => {
    setSelectedRequest(request)
  }

  /**
   * Close detail dialog
   * @description Closes the dialog and resets state
   */
  const closeDialog = () => {
    setSelectedRequest(null)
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

  /**
   * Get status badge variant and text
   * @description Returns appropriate badge styling for request status
   * @param status - The request status
   * @returns Object with variant and text for badge
   */
  const getStatusBadge = (status: RejectedRequest['status']) => {
    switch (status) {
      case 'DECLINED':
        return { variant: 'destructive' as const, text: 'Đã từ chối', className: 'bg-red-100 text-red-800' }
      case 'CANCELLED':
        return { variant: 'secondary' as const, text: 'Đã hủy', className: 'bg-gray-100 text-gray-800' }
      case 'EXPIRED':
        return { variant: 'outline' as const, text: 'Hết hạn', className: 'bg-orange-100 text-orange-800' }
      default:
        return { variant: 'outline' as const, text: status, className: '' }
    }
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
              <TableHead>Ngày từ chối</TableHead>
              <TableHead>Số tiền</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Lý do</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-gray-500">
                  Không có yêu cầu nào bị từ chối
                </TableCell>
              </TableRow>
            ) : (
              requests.map((request) => {
                const statusBadge = getStatusBadge(request.status)
                return (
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
                    <TableCell>
                      {format(request.rejectedDate, 'dd/MM/yyyy', { locale: vi })}
                    </TableCell>
                    <TableCell>{formatCurrency(request.amount)}</TableCell>
                    <TableCell>
                      <Badge className={statusBadge.className}>
                        {statusBadge.text}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="truncate" title={request.rejectionReason}>
                        {request.rejectionReason}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleViewDetails(request)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        Xem
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Detail Dialog */}
      <Dialog open={!!selectedRequest} onOpenChange={closeDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Chi tiết yêu cầu bị từ chối</DialogTitle>
            <DialogDescription>
              Thông tin chi tiết về yêu cầu {selectedRequest?.type} đã bị từ chối
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-6">
              {/* Request Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    {selectedRequest.type === 'COD' ? (
                      <Package className="h-4 w-4" />
                    ) : (
                      <Truck className="h-4 w-4" />
                    )}
                    Loại yêu cầu
                  </div>
                  <Badge variant={selectedRequest.type === 'COD' ? 'default' : 'secondary'}>
                    {selectedRequest.type === 'COD' ? 'COD' : 'Street-turn'}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <Package className="h-4 w-4" />
                    Mã Container
                  </div>
                  <p className="font-mono text-lg">{selectedRequest.containerNumber}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <User className="h-4 w-4" />
                    Công ty
                  </div>
                  <p>{selectedRequest.company}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <DollarSign className="h-4 w-4" />
                    Số tiền
                  </div>
                  <p className="text-lg font-semibold text-gray-600">
                    {formatCurrency(selectedRequest.amount)}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <Calendar className="h-4 w-4" />
                    Ngày yêu cầu
                  </div>
                  <p>{format(selectedRequest.requestDate, 'dd/MM/yyyy HH:mm', { locale: vi })}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <Calendar className="h-4 w-4" />
                    Ngày từ chối
                  </div>
                  <p>{format(selectedRequest.rejectedDate, 'dd/MM/yyyy HH:mm', { locale: vi })}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <User className="h-4 w-4" />
                    Người từ chối
                  </div>
                  <p>{selectedRequest.rejectedBy}</p>
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-medium text-gray-700">Trạng thái</div>
                  <Badge className={getStatusBadge(selectedRequest.status).className}>
                    {getStatusBadge(selectedRequest.status).text}
                  </Badge>
                </div>
              </div>

              {/* Rejection Reason */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <AlertCircle className="h-4 w-4 text-red-500" />
                  Lý do từ chối
                </div>
                <div className="p-3 bg-red-50 border border-red-200 rounded-md">
                  <p className="text-red-800">{selectedRequest.rejectionReason}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}