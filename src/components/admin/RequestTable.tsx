'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CalendarIcon, Download, Search } from 'lucide-react'
import { format } from 'date-fns'
import { vi } from 'date-fns/locale'
import { cn } from '@/lib/utils'

interface RequestTableProps {
  children: React.ReactNode
  title?: string
  showExport?: boolean
  showDateFilter?: boolean
  showSearch?: boolean
  showTabs?: boolean
}

/**
 * Reusable table component for admin request management
 * @description Provides common functionality like search, date filtering, and export
 * @param children - The content to render inside the table
 * @param title - Optional title for the table
 * @param showExport - Whether to show export button
 * @param showDateFilter - Whether to show date range filter
 * @param showSearch - Whether to show search input
 * @param showTabs - Whether to show COD/Street-turn tabs
 * @returns JSX element for the request table
 */
export function RequestTable({
  children,
  title,
  showExport = true,
  showDateFilter = true,
  showSearch = true,
  showTabs = true
}: RequestTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [dateFrom, setDateFrom] = useState<Date | undefined>()
  const [dateTo, setDateTo] = useState<Date | undefined>()
  const [activeTab, setActiveTab] = useState('all')

  /**
   * Handle export functionality
   * @description Exports current filtered data to Excel format
   */
  const handleExport = () => {
    // TODO: Implement export functionality
    console.log('Exporting data...', { searchTerm, dateFrom, dateTo, activeTab })
  }

  /**
   * Clear all filters
   * @description Resets search term and date filters
   */
  const clearFilters = () => {
    setSearchTerm('')
    setDateFrom(undefined)
    setDateTo(undefined)
  }

  return (
    <div className="space-y-4">
      {/* Header with filters */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div className="flex flex-col sm:flex-row gap-4 flex-1">
          {/* Search */}
          {showSearch && (
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Tìm kiếm theo mã container, công ty..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          )}

          {/* Date filters */}
          {showDateFilter && (
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'w-[140px] justify-start text-left font-normal',
                      !dateFrom && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateFrom ? format(dateFrom, 'dd/MM/yyyy', { locale: vi }) : 'Từ ngày'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateFrom}
                    onSelect={setDateFrom}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'w-[140px] justify-start text-left font-normal',
                      !dateTo && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateTo ? format(dateTo, 'dd/MM/yyyy', { locale: vi }) : 'Đến ngày'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateTo}
                    onSelect={setDateTo}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>

              <Button variant="outline" onClick={clearFilters}>
                Xóa bộ lọc
              </Button>
            </div>
          )}
        </div>

        {/* Export button */}
        {showExport && (
          <Button onClick={handleExport} className="flex items-center gap-2">
            <Download className="h-4 w-4" />
            Xuất Excel
          </Button>
        )}
      </div>

      {/* Content with optional tabs */}
      {showTabs ? (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">Tất cả</TabsTrigger>
            <TabsTrigger value="cod">COD</TabsTrigger>
            <TabsTrigger value="street-turn">Street-turn</TabsTrigger>
          </TabsList>
          <TabsContent value="all" className="mt-4">
            {children}
          </TabsContent>
          <TabsContent value="cod" className="mt-4">
            {children}
          </TabsContent>
          <TabsContent value="street-turn" className="mt-4">
            {children}
          </TabsContent>
        </Tabs>
      ) : (
        <div className="mt-4">
          {children}
        </div>
      )}
    </div>
  )
}