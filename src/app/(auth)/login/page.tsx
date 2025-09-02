import { Suspense } from 'react'
import LoginForm from '@/components/auth/LoginForm'
import { LtaLoadingFullscreen } from '@/components/ui/ltaloading'

function LoginContent() {
  return <LoginForm />
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LtaLoadingFullscreen text="Đang tải..." />}>
      <LoginContent />
    </Suspense>
  )
} 