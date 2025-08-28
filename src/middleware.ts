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
    const { data: { user } } = await supabase.auth.getUser()
    const { pathname } = request.nextUrl

    // Cho phép truy cập tự do vào auth routes
    if (pathname.startsWith('/login') || pathname.startsWith('/register')) {
      // Nếu đã đăng nhập, redirect về home để role-based routing xử lý
      if (user) {
        return NextResponse.redirect(new URL('/', request.url))
      }
      return response
    }

    // Bảo vệ các routes chính (main)
    if (pathname.startsWith('/dispatcher') || 
        pathname.startsWith('/carrier-admin') || 
        pathname.startsWith('/reports') ||
        pathname.startsWith('/account') ||
        pathname.startsWith('/admin')) {
      
      // Nếu chưa đăng nhập, redirect về login
      if (!user) {
        const redirectUrl = new URL('/login', request.url)
        redirectUrl.searchParams.set('redirectTo', pathname)
        return NextResponse.redirect(redirectUrl)
      }

      // Lấy thông tin profile để kiểm tra role
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (profile?.role) {
        // Kiểm tra quyền truy cập dựa trên role
        if (pathname.startsWith('/dispatcher') && profile.role !== 'DISPATCHER') {
          return NextResponse.redirect(new URL('/', request.url))
        }
        if (pathname.startsWith('/carrier-admin') && profile.role !== 'PLATFORM_ADMIN') {
          return NextResponse.redirect(new URL('/', request.url))
        }
        if (pathname.startsWith('/admin') && profile.role !== 'PLATFORM_ADMIN') {
          return NextResponse.redirect(new URL('/', request.url))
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
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}