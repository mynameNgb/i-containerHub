'use client'

import { useState, useEffect } from 'react'
import { Search, Container, FileText, Building2, Command as CommandIcon } from 'lucide-react'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

interface GlobalSearchCommandProps {
  userRole: string
}

interface SearchResult {
  id: string
  type: 'container' | 'booking' | 'organization' | 'cod_request'
  title: string
  subtitle?: string
  url: string
  icon: React.ReactNode
}

/**
 * Global search command component that provides quick search functionality
 * across containers, bookings, organizations, and COD requests
 * @param userRole - Current user's role to determine search scope
 */
export default function GlobalSearchCommand({ userRole }: GlobalSearchCommandProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  // Handle keyboard shortcut (Ctrl+K or Cmd+K)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((open) => !open)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])

  // Search function
  const performSearch = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([])
      return
    }

    setLoading(true)
    const supabase = createClient()
    const searchResults: SearchResult[] = []

    try {
      // Search containers by container numbers
      const { data: containers } = await supabase
        .from('import_containers')
        .select('id, container_numbers, shipping_line_name')
        .or(`container_numbers.cs.{"${searchQuery}"}`)
        .limit(5)

      containers?.forEach((container) => {
        const matchingNumbers = container.container_numbers?.filter((num: string) => 
          num.toLowerCase().includes(searchQuery.toLowerCase())
        ) || []
        
        if (matchingNumbers.length > 0) {
          searchResults.push({
            id: container.id,
            type: 'container',
            title: matchingNumbers.join(', '),
            subtitle: container.shipping_line_name || 'Unknown Shipping Line',
            url: `/dashboard/marketplace?container=${matchingNumbers[0]}`,
            icon: <Container className="h-4 w-4" />
          })
        }
      })

      // Search export bookings by booking numbers
      const { data: bookings } = await supabase
        .from('export_bookings')
        .select('id, booking_number, shipping_line_name')
        .ilike('booking_number', `%${searchQuery}%`)
        .limit(5)

      bookings?.forEach((booking) => {
        searchResults.push({
          id: booking.id,
          type: 'booking',
          title: booking.booking_number,
          subtitle: booking.shipping_line_name || 'Unknown Shipping Line',
          url: `/dashboard/export-bookings?booking=${booking.booking_number}`,
          icon: <FileText className="h-4 w-4" />
        })
      })

      // Search organizations by name
      const { data: organizations } = await supabase
        .from('organizations')
        .select('id, name, type')
        .ilike('name', `%${searchQuery}%`)
        .limit(5)

      organizations?.forEach((org) => {
        searchResults.push({
          id: org.id,
          type: 'organization',
          title: org.name,
          subtitle: org.type?.replace('_', ' ') || 'Organization',
          url: `/dashboard/organizations/${org.id}`,
          icon: <Building2 className="h-4 w-4" />
        })
      })

      // Search COD requests if user has access
      if (['PLATFORM_ADMIN', 'CARRIER_ADMIN', 'DISPATCHER'].includes(userRole)) {
        const { data: codRequests } = await supabase
          .from('cod_requests')
          .select('id, container_numbers, status')
          .or(`container_numbers.cs.{"${searchQuery}"}`)
          .limit(5)

        codRequests?.forEach((request) => {
          const matchingNumbers = request.container_numbers?.filter((num: string) => 
            num.toLowerCase().includes(searchQuery.toLowerCase())
          ) || []
          
          if (matchingNumbers.length > 0) {
            searchResults.push({
              id: request.id,
              type: 'cod_request',
              title: `COD: ${matchingNumbers.join(', ')}`,
              subtitle: `Status: ${request.status}`,
              url: `/dashboard/cod-requests/${request.id}`,
              icon: <FileText className="h-4 w-4" />
            })
          }
        })
      }

      setResults(searchResults)
    } catch (error) {
      console.error('Search error:', error)
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  // Handle search input change
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      performSearch(query)
    }, 300) // Debounce search

    return () => clearTimeout(timeoutId)
  }, [query, userRole])

  // Handle result selection
  const handleSelect = (result: SearchResult) => {
    setOpen(false)
    setQuery('')
    router.push(result.url)
  }

  return (
    <>
      {/* Search trigger button */}
      <Button
        variant="outline"
        className="relative h-9 w-9 p-0 xl:h-10 xl:w-60 xl:justify-start xl:px-3 xl:py-2"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4 xl:mr-2" />
        <span className="hidden xl:inline-flex">Tìm kiếm...</span>
        <kbd className="pointer-events-none absolute right-1.5 top-2 hidden h-6 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 xl:flex">
          <span className="text-xs">⌘</span>K
        </kbd>
      </Button>

      {/* Search dialog */}
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Tìm kiếm container, booking, tổ chức..."
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>
            {loading ? 'Đang tìm kiếm...' : 'Không tìm thấy kết quả nào.'}
          </CommandEmpty>
          
          {results.length > 0 && (
            <CommandGroup heading="Kết quả tìm kiếm">
              {results.map((result) => (
                <CommandItem
                  key={`${result.type}-${result.id}`}
                  value={result.title}
                  onSelect={() => handleSelect(result)}
                  className="flex items-center gap-2 p-2"
                >
                  {result.icon}
                  <div className="flex flex-col">
                    <span className="font-medium">{result.title}</span>
                    {result.subtitle && (
                      <span className="text-sm text-muted-foreground">
                        {result.subtitle}
                      </span>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          
          <CommandSeparator />
          <CommandGroup heading="Gợi ý">
            <CommandItem className="flex items-center gap-2 p-2">
              <CommandIcon className="h-4 w-4" />
              <span>Nhấn <kbd className="px-1 py-0.5 text-xs bg-muted rounded">⌘K</kbd> để mở tìm kiếm</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  )
}