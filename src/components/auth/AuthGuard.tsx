'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers/AuthProvider'
import { LtaLoadingFullscreen } from '@/components/ui/ltaloading'

interface AuthGuardProps {
  children: React.ReactNode
  requireAuth?: boolean
  redirectTo?: string
}

export default function AuthGuard({ 
  children, 
  requireAuth = false, 
  redirectTo = '/login' 
}: AuthGuardProps) {
  const { user, isLoading } = useAuth()
  const router = useRouter()
  const [authCheckComplete, setAuthCheckComplete] = useState(false)

  // Debug logging
  console.log('AuthGuard render:', { 
    isLoading, 
    hasUser: !!user, 
    requireAuth,
    userEmail: user?.email,
    authCheckComplete
  })

  // TEMPORARY FIX: Force complete after mount to bypass loading issue
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      console.warn('AuthGuard: Forcing auth check completion due to hook loading issue')
      setAuthCheckComplete(true)
    }, 1000) // 1 second

    return () => clearTimeout(timeoutId)
  }, [])

  useEffect(() => {
    // Mark auth check as complete when we have definitive state
    if (!isLoading) {
      setAuthCheckComplete(true)
    }
  }, [isLoading])

  useEffect(() => {
    // Don't do anything while still loading
    if (isLoading || !authCheckComplete) {
      console.log('AuthGuard: Still loading authentication...')
      return
    }

    console.log('AuthGuard: Authentication check complete', {
      requireAuth,
      hasUser: !!user,
      userRole: user?.role,
      currentPath: typeof window !== 'undefined' ? window.location.pathname : 'server'
    })

    // Only handle authentication requirement, not role-based redirects
    if (requireAuth && !user) {
      console.log('AuthGuard: Redirecting to login (no user, auth required)')
      router.push(redirectTo)
    }
  }, [isLoading, user, requireAuth, redirectTo, router, authCheckComplete])

  // More explicit condition check - TEMPORARILY RELAXED
  const shouldShowLoading = !authCheckComplete && (requireAuth && !user)
  console.log('AuthGuard: shouldShowLoading =', shouldShowLoading, { 
    isLoading, 
    authCheckComplete,
    requireAuth, 
    hasUser: !!user 
  })

  if (shouldShowLoading) {
    // Luôn render loading khi chưa xác thực xong hoặc đang chờ redirect
    return <LtaLoadingFullscreen text="Đang xác thực..." />
  }

  return <>{children}</>
}