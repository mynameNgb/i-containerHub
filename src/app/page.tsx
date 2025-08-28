'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@/hooks/use-user'
import { Loader2 } from 'lucide-react'

/**
 * Root page that redirects users to their appropriate dashboard based on role
 * Uses client-side redirect to avoid conflicts with middleware
 */
export default function HomePage() {
  const { user, loading } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace('/login')
      } else {
        // Redirect based on user role
        switch (user.profile?.role) {
          case 'DISPATCHER':
            router.replace('/dispatcher')
            break
          case 'PLATFORM_ADMIN':
            router.replace('/carrier-admin')
            break
          default:
            router.replace('/reports')
        }
      }
    }
  }, [user, loading, router])

  // Show loading while determining redirect
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  )
}