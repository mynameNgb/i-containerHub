import { Suspense } from 'react'
import ResetPasswordForm from '@/components/auth/ResetPasswordForm'
import { LtaLoadingFullscreen } from '@/components/ui/ltaloading'

function ResetPasswordContent() {
  return <ResetPasswordForm />
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<LtaLoadingFullscreen text="Đang tải..." />}>
      <ResetPasswordContent />
    </Suspense>
  )
} 