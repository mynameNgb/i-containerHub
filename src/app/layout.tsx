import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { AuthProvider } from '@/components/providers/AuthProvider'
import ClientLayout from '@/components/layouts/ClientLayout'

const inter = Inter({ 
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
})

export const metadata: Metadata = {
  title: 'i-ContainerHub@LTA',
  description: 'Hệ thống tối ưu hóa logistics container thông qua hoạt động Re-use container.',
  icons: {
    icon: 'https://uelfhngfhiirnxinvtbg.supabase.co/storage/v1/object/public/assets/logo.png',
    shortcut: 'https://uelfhngfhiirnxinvtbg.supabase.co/storage/v1/object/public/assets/logo.png',
    apple: 'https://uelfhngfhiirnxinvtbg.supabase.co/storage/v1/object/public/assets/logo.png',
  },
  manifest: '/manifest.json',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" className={inter.variable}>
      <head>
        <script src="/polyfill.js" />
      </head>
      <body className="min-h-screen font-sans antialiased bg-background" suppressHydrationWarning>
        <AuthProvider>
          <ClientLayout>
            {children}
          </ClientLayout>
        </AuthProvider>
      </body>
    </html>
  )
}