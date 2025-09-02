import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Middleware để quản lý authentication và routing
 * @description Xử lý authentication và điều hướng người dùng dựa trên role
 * @param request NextRequest object
 * @returns NextResponse với redirect hoặc continue
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value,
            ...options,
          })
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          response.cookies.set({
            name,
            value,
            ...options,
          })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value: '',
            ...options,
          })
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          response.cookies.set({
            name,
            value: '',
            ...options,
          })
        },
      },
    }
  )

  try {
    // Debug: log cookie và url với timestamp để track khi nào middleware chạy
    const cookieKeys = request.cookies.getAll().map(c => c.name).join(', ')
    const timestamp = new Date().toISOString()
    console.log(`[Middleware ${timestamp}] Request:`, request.nextUrl.pathname, '| Cookies:', cookieKeys)
    
    const { pathname } = request.nextUrl
    
    // Kiểm tra auth token trong cookie trước để tránh gọi Supabase API không cần thiết
    const authToken = request.cookies.get('sb-45-auth-token')?.value
    const hasAuthToken = !!authToken && authToken !== ''
    
    console.log(`[Middleware ${timestamp}] Auth token present:`, hasAuthToken)

    // Cho phép truy cập tự do vào auth routes
    if (pathname.startsWith('/login') || pathname.startsWith('/register')) {
      // CHỈ redirect nếu là navigation request thực sự, không phải prefetch
      if (hasAuthToken) {
        const acceptHeader = request.headers.get('accept') || ''
        const isNavigation = acceptHeader.includes('text/html')
        const userAgent = request.headers.get('user-agent') || ''
        const isPrefetch = request.headers.get('purpose') === 'prefetch'
        
        // Chỉ redirect khi là navigation thực sự từ user
        if (isNavigation && !isPrefetch && !userAgent.includes('bot')) {
          return NextResponse.redirect(new URL('/', request.url))
        }
      }
      return response
    }

    // Bảo vệ các routes chính (main)
    if (pathname.startsWith('/dispatcher') || 
        pathname.startsWith('/carrier-admin') || 
        pathname.startsWith('/reports') ||
        pathname.startsWith('/account') ||
        pathname.startsWith('/admin')) {
      // Nếu không có auth token, chỉ redirect nếu là request navigation thực sự
      if (!hasAuthToken) {
        const acceptHeader = request.headers.get('accept') || ''
        const isNavigation = acceptHeader.includes('text/html')
        const isStatic = [
          '.json', '.js', '.css', '.map', '.ico', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.woff', '.woff2', '.ttf', '.eot', '.otf', '.txt', '.xml', '.webmanifest'
        ].some(ext => pathname.endsWith(ext))
        const isManifestOrPolyfill = pathname.includes('manifest') || pathname.includes('polyfill')
        
        if (!isNavigation || isStatic || isManifestOrPolyfill) {
          return response
        }
        
        // Nếu là navigation thực sự, redirect về login
        const redirectUrl = new URL('/login', request.url)
        redirectUrl.searchParams.set('redirectTo', pathname)
        return NextResponse.redirect(redirectUrl)
      }
      
      // Có auth token - chỉ verify với Supabase khi thực sự cần thiết (ví dụ: cho admin routes)
      if (pathname.startsWith('/admin')) {
        // Chỉ verify user cho admin routes vì cần check role
        const { data: { user } } = await supabase.auth.getUser()
        console.log('[Middleware] Supabase user (admin check):', user?.email)
        
        if (!user) {
          const redirectUrl = new URL('/login', request.url)
          redirectUrl.searchParams.set('redirectTo', pathname)
          return NextResponse.redirect(redirectUrl)
        }
      }
    }

    return response
  } catch (error) {
    console.error('Middleware error:', error)
    // Trong trường hợp lỗi, cho phép request tiếp tục
    return response
  }
}

export const config = {
  matcher: [
    /*
     * Only match specific page routes that need auth protection
     * Exclude all static assets and Next.js internals
     */
    '/',
    '/login',
    '/register', 
    '/dispatcher/:path*',
    '/carrier-admin/:path*', 
    '/reports/:path*',
    '/account/:path*',
    '/admin/:path*',
    '/marketplace/:path*',
    '/billing/:path*',
    '/test-auth-optimization',
  ],
}