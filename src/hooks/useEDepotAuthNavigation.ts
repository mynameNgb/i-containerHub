'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, usePathname } from 'next/navigation'
import { SessionManager } from '@/lib/utils/session-manager'
import { eDepotApiService } from '@/lib/services/edepot-api'

// Export type for compatibility
export interface UseEDepotAuthReturn {
  user: any | null
  isLoading: boolean
  logout: () => Promise<void>
  refreshUser: () => void
}

// Navigation-based auth validation instead of visibility-based
class NavigationAuthManager {
  private static instance: NavigationAuthManager
  private lastValidatedPath: string | null = null
  private validationInProgress = false

  static getInstance(): NavigationAuthManager {
    if (!NavigationAuthManager.instance) {
      NavigationAuthManager.instance = new NavigationAuthManager()
    }
    return NavigationAuthManager.instance
  }

  shouldValidateForPath(currentPath: string): boolean {
    // Chỉ validate khi:
    // 1. Path thay đổi (navigation thực sự)  
    // 2. Chưa validate cho path này
    // 3. Không đang validate
    // 4. HOẶC là public path nhưng có auth session (user đã login)
    const hasAuthSession = typeof window !== 'undefined' && (
      localStorage.getItem('sb-45-auth-token') !== null || 
      document.cookie.includes('sb-45-auth-token')
    )
    
    return (
      !this.validationInProgress &&
      (this.lastValidatedPath !== currentPath || 
       (this.isPublicPath(currentPath) && hasAuthSession))
    )
  }

  private isPublicPath(path: string): boolean {
    const publicPaths = ['/login', '/register', '/forgot-password', '/auth-behavior', '/test-no-reload']
    return publicPaths.some(publicPath => path.startsWith(publicPath))
  }

  markPathValidated(path: string): void {
    this.lastValidatedPath = path
  }

  setValidationInProgress(inProgress: boolean): void {
    this.validationInProgress = inProgress
  }

  reset(): void {
    this.lastValidatedPath = null
    this.validationInProgress = false
  }
}

export const navigationAuthManager = NavigationAuthManager.getInstance()

// Enhanced useEDepotAuth with navigation-based validation
export function useEDepotAuthNavigation() {
  const [user, setUser] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const supabase = createClient()
  const router = useRouter()
  const pathname = usePathname()
  
  const isLoadingRef = useRef(false)
  const abortControllerRef = useRef<AbortController | null>(null)

  /**
   * Load user with navigation-based validation
   */
  const loadUser = useCallback(async (forceLoad = false) => {
    // Skip if already loading to prevent race conditions
    if (isLoadingRef.current && !forceLoad) {
      console.log('useEDepotAuthNav: Already loading, skipping')
      return
    }

    // Check if we need validation for current path
    if (!forceLoad && !navigationAuthManager.shouldValidateForPath(pathname)) {
      console.log('useEDepotAuthNav: No validation needed for path:', pathname)
      return
    }

    try {
      isLoadingRef.current = true
      navigationAuthManager.setValidationInProgress(true)
      setIsLoading(true)

      // Cancel any previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      abortControllerRef.current = new AbortController()

      console.log('useEDepotAuthNav: Loading user for path:', pathname)

      // 1. Security & Session Validation
      const { data: { user: supabaseUser }, error: supabaseError } = await supabase.auth.getUser()
      
      console.log('useEDepotAuthNav: Supabase auth check:', {
        hasUser: !!supabaseUser,
        userId: supabaseUser?.id,
        email: supabaseUser?.email,
        error: supabaseError?.message
      })
      
      if (supabaseError || !supabaseUser) {
        console.log('useEDepotAuthNav: No valid Supabase session')
        setUser(null)
        SessionManager.clearSession()
        navigationAuthManager.reset()
        return
      }

      // 2. State Synchronization - Skip eDepot for now to test loading issue
      try {
        // Temporarily skip eDepot API call to test if it's causing the hang
        console.log('useEDepotAuthNav: Skipping eDepot API call for testing')
        
        const userData = {
          id: supabaseUser.id,
          email: supabaseUser.email,
          fullName: supabaseUser.user_metadata?.full_name || 'User',
          // Add other properties as needed
        }
        
        // 3. Current Implementation - Cache session
        SessionManager.saveSession(userData)
        setUser(userData)
        navigationAuthManager.markPathValidated(pathname)
        
        console.log('useEDepotAuthNav: User loaded and cached for path:', pathname)
      } catch (error) {
        console.error('useEDepotAuthNav: Error:', error)
        // Fallback to Supabase user data
        const fallbackUser = {
          id: supabaseUser.id,
          email: supabaseUser.email,
          fullName: supabaseUser.user_metadata?.full_name || 'User'
        }
        setUser(fallbackUser)
        SessionManager.saveSession(fallbackUser)
      }

    } catch (error) {
      console.error('useEDepotAuthNav: Load user error:', error)
      setUser(null)
      SessionManager.clearSession()
    } finally {
      setIsLoading(false)
      isLoadingRef.current = false
      navigationAuthManager.setValidationInProgress(false)
    }
  }, [supabase, pathname])

  /**
   * Logout function
   */
  const logout = useCallback(async () => {
    try {
      console.log('useEDepotAuthNav: Logging out')
      
      // Clear all states
      setUser(null)
      SessionManager.clearSession()
      navigationAuthManager.reset()
      
      // Logout from Supabase
      await supabase.auth.signOut()
      
      // Note: eDepot API doesn't have logout method, session will expire naturally
      console.log('useEDepotAuthNav: Logout completed')
      
    } catch (error) {
      console.error('useEDepotAuthNav: Logout error:', error)
    }
  }, [supabase])

  // Initial load - check cache first
  useEffect(() => {
    console.log('useEDepotAuthNav: Initial effect running')
    
    const cachedUser = SessionManager.getSession()
    if (cachedUser && !SessionManager.needsRefresh()) {
      setUser(cachedUser)
      setIsLoading(false)
      navigationAuthManager.markPathValidated(pathname)
      console.log('useEDepotAuthNav: Restored user from cache')
    } else {
      console.log('useEDepotAuthNav: No cache or needs refresh, loading user...')
      loadUser(true) // Force initial load
    }

    // Timeout fallback to prevent infinite loading
    const timeoutId = setTimeout(() => {
      if (isLoadingRef.current) {
        console.warn('useEDepotAuthNav: Loading timeout, setting loading to false')
        setIsLoading(false)
        isLoadingRef.current = false
        navigationAuthManager.setValidationInProgress(false)
      }
    }, 15000) // 15 second timeout

    return () => {
      clearTimeout(timeoutId)
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      isLoadingRef.current = false
    }
  }, [])

  // Navigation-based validation
  useEffect(() => {
    // Chỉ validate khi pathname thay đổi (navigation thực sự)
    if (navigationAuthManager.shouldValidateForPath(pathname)) {
      console.log('useEDepotAuthNav: Path changed, validating auth for:', pathname)
      loadUser(false) // Không force, để function tự quyết định
    }
  }, [pathname, loadUser])

  // Listen to auth state changes (login/logout events)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('useEDepotAuthNav: Auth state changed:', event)
        
        if (event === 'SIGNED_OUT') {
          setUser(null)
          SessionManager.clearSession()
          navigationAuthManager.reset()
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          await loadUser(true)
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [supabase, loadUser])

  return {
    user,
    isLoading,
    logout,
    refreshUser: () => loadUser(true)
  }
}
