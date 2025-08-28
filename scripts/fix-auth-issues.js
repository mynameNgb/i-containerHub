const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

// Load environment variables
require('dotenv').config()

// Validate environment variables
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing required environment variables!')
  console.log('Required variables:')
  console.log('- NEXT_PUBLIC_SUPABASE_URL')
  console.log('- SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })

async function checkNextConfig() {
  console.log('🔍 Kiểm tra next.config.mjs...')
  const nextConfigPath = path.join(process.cwd(), 'next.config.mjs')
  
  try {
    let content = fs.readFileSync(nextConfigPath, 'utf8')
    if (!content.includes('unstable_allowDynamic')) {
      const newConfig = `
export default {
  experimental: {
    serverActions: true,
  },
  webpack: (config) => {
    config.externals = [...(config.externals || []), 'cache-manager'];
    return config;
  },
  images: {
    domains: ['localhost'],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
}`
      fs.writeFileSync(nextConfigPath, newConfig)
      console.log('✅ Đã cập nhật next.config.mjs')
    }
  } catch (error) {
    console.error('❌ Lỗi khi kiểm tra next.config.mjs:', error)
  }
}

async function clearCacheAndModules() {
  console.log('🧹 Xóa cache và node_modules...')
  try {
    // Remove .next cache
    if (fs.existsSync('.next')) {
      fs.rmSync('.next', { recursive: true })
      console.log('✅ Đã xóa .next cache')
    }
    
    // Clear npm cache
    execSync('npm cache clean --force')
    console.log('✅ Đã xóa npm cache')
    
    // Remove node_modules and reinstall
    if (fs.existsSync('node_modules')) {
      fs.rmSync('node_modules', { recursive: true })
      console.log('✅ Đã xóa node_modules')
      
      execSync('npm install')
      console.log('✅ Đã cài lại dependencies')
    }
  } catch (error) {
    console.error('❌ Lỗi khi xóa cache:', error)
  }
}

async function fixAuthIssues() {
  console.log('🔧 Bắt đầu sửa lỗi authentication...\n')
  
  // Check và sửa next.config.mjs
  await checkNextConfig()

  // 1. Kiểm tra kết nối database
  try {
    console.log('1️⃣ Kiểm tra kết nối database...')
    const { data, error } = await supabase.from('profiles').select('count').single()
    if (error) throw error
    console.log('✅ Kết nối database OK\n')
  } catch (error) {
    console.error('❌ Lỗi kết nối database:', error.message)
    return
  }

  // 2. Fix role issues
  try {
    console.log('2️⃣ Kiểm tra và sửa role...')
    const { data: brokenRoles, error: roleError } = await supabase
      .from('profiles')
      .select('id, role')
      .or('role.neq.DISPATCHER,role.neq.PLATFORM_ADMIN')
    
    if (roleError) throw roleError

    if (brokenRoles?.length > 0) {
      console.log(`🔎 Tìm thấy ${brokenRoles.length} tài khoản cần sửa role`)
      
      for (const user of brokenRoles) {
        if (user.role === 'CARRIER_ADMIN') {
          const { error: updateError } = await supabase
            .from('profiles')
            .update({ role: 'PLATFORM_ADMIN' })
            .eq('id', user.id)
          
          if (updateError) throw updateError
          console.log(`✅ Đã cập nhật role cho user ${user.id}: CARRIER_ADMIN → PLATFORM_ADMIN`)
        }
      }
    } else {
      console.log('✅ Không tìm thấy role nào cần sửa\n')
    }
  } catch (error) {
    console.error('❌ Lỗi khi sửa role:', error.message)
  }

  // 3. Check và cập nhật Auth Settings
  try {
    console.log('3️⃣ Kiểm tra Auth settings...')
    const { data: authSettings, error: authError } = await supabase
      .from('auth.config')
      .select('*')
      .single()
    
    if (authError) throw authError

    // Cập nhật auth settings nếu cần
    const updates = {
      enable_signup: true,
      enable_confirmations: false,
      jwt_exp: 3600 // 1 hour
    }

    const { error: updateError } = await supabase
      .from('auth.config')
      .update(updates)
      .eq('id', authSettings.id)

    if (updateError) throw updateError
    console.log('✅ Đã cập nhật auth settings\n')
  } catch (error) {
    console.error('❌ Lỗi khi cập nhật auth settings:', error.message)
  }

  // 4. Clear redis cache nếu có
  try {
    console.log('4️⃣ Clear redis cache...')
    const { error: redisError } = await supabase.rpc('clear_auth_cache')
    if (redisError) throw redisError
    console.log('✅ Đã clear redis cache\n')
  } catch (error) {
    console.error('❌ Lỗi khi clear redis cache:', error.message)
  }

  // 5. Kiểm tra middleware config
  try {
    console.log('5️⃣ Kiểm tra middleware...')
    const middlewarePath = path.join(process.cwd(), 'src', 'middleware.ts')
    let middlewareContent = fs.readFileSync(middlewarePath, 'utf8')

    // Kiểm tra và sửa role check trong middleware
    if (middlewareContent.includes("role !== 'CARRIER_ADMIN'")) {
      middlewareContent = middlewareContent.replace(
        "role !== 'CARRIER_ADMIN'",
        "role !== 'PLATFORM_ADMIN'"
      )
      fs.writeFileSync(middlewarePath, middlewareContent)
      console.log('✅ Đã cập nhật role check trong middleware\n')
    }
  } catch (error) {
    console.error('❌ Lỗi khi kiểm tra middleware:', error.message)
  }

  // 6. Kiểm tra test admin account
  try {
    console.log('6️⃣ Kiểm tra tài khoản admin test...')
    const testEmail = 'lta.admin.26062025@test.com'
    
    // Kiểm tra user tồn tại
    const { data: user, error: userError } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', testEmail)
      .single()

    if (userError) {
      console.log('🔄 Tài khoản admin test chưa tồn tại, tiến hành tạo...')
      
      // Tạo auth user
      const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
        email: testEmail,
        password: 'password',
        email_confirm: true
      })

      if (authError) throw authError

      // Tạo profile với role PLATFORM_ADMIN
      const { error: profileError } = await supabase
        .from('profiles')
        .insert({
          id: authUser.user.id,
          email: testEmail,
          role: 'PLATFORM_ADMIN',
          full_name: 'LTA Admin Test',
          created_at: new Date().toISOString()
        })

      if (profileError) throw profileError
      
      console.log('✅ Đã tạo tài khoản admin test')
    } else {
      // Kiểm tra role
      if (user.role !== 'PLATFORM_ADMIN') {
        const { error: updateError } = await supabase
          .from('profiles')
          .update({ role: 'PLATFORM_ADMIN' })
          .eq('id', user.id)

        if (updateError) throw updateError
        console.log('✅ Đã cập nhật role thành PLATFORM_ADMIN')
      }
      
      // Test login
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: testEmail,
        password: 'password'
      })

      if (signInError) throw signInError
      console.log('✅ Test login thành công với tài khoản admin')
    }
  } catch (error) {
    console.error('❌ Lỗi khi kiểm tra tài khoản admin test:', error.message)
  }

  // Clear cache và reinstall modules
  await clearCacheAndModules()

  // Kiểm tra và sửa AuthGuard component
  try {
    console.log('6️⃣ Kiểm tra AuthGuard component...')
    const authGuardPath = path.join(process.cwd(), 'src', 'components', 'auth', 'AuthGuard.tsx')
    let content = fs.readFileSync(authGuardPath, 'utf8')

    // Thêm debug logs
    if (!content.includes('console.log(')) {
      content = content.replace(
        'useEffect(() => {',
        `useEffect(() => {
          console.log('AuthGuard Debug:', {
            isLoading,
            isAuthenticated,
            user,
            currentPath: window.location.pathname
          })`
      )
      fs.writeFileSync(authGuardPath, content)
      console.log('✅ Đã thêm debug logs vào AuthGuard')
    }
  } catch (error) {
    console.error('❌ Lỗi khi sửa AuthGuard:', error)
  }

  // Kiểm tra LoginForm component
  try {
    console.log('7️⃣ Kiểm tra LoginForm component...')
    const loginFormPath = path.join(process.cwd(), 'src', 'components', 'auth', 'LoginForm.tsx')
    let content = fs.readFileSync(loginFormPath, 'utf8')

    // Thêm error boundary và detailed logging
    if (!content.includes('ErrorBoundary')) {
      const errorBoundaryCode = `
import { ErrorBoundary } from '@/components/common/ErrorBoundary'

export default function LoginForm() {
  return (
    <ErrorBoundary>
      <LoginFormContent />
    </ErrorBoundary>
  )
}

function LoginFormContent() {
`
      content = content.replace('export default function LoginForm() {', errorBoundaryCode)
      fs.writeFileSync(loginFormPath, content)
      console.log('✅ Đã thêm Error Boundary vào LoginForm')
    }
  } catch (error) {
    console.error('❌ Lỗi khi sửa LoginForm:', error)
  }

  console.log('\n🏁 Hoàn tất quá trình sửa lỗi!\n')
  
  // Detailed next steps
  console.log('Các bước tiếp theo:')
  console.log('1. Chạy lệnh sau để rebuild project:')
  console.log('   npm run build && npm start')
  console.log('\n2. Clear browser data:')
  console.log('   - Cache')
  console.log('   - Cookies')
  console.log('   - Local Storage')
  console.log('   - IndexedDB')
  console.log('\n3. Kiểm tra console trong DevTools để xem detailed logs')
  console.log('\n4. Nếu vẫn gặp lỗi, chạy:')
  console.log('   npm run dev -- --debug\n')
  
  console.log('Debug Information:')
  try {
    const packageJson = require(path.join(process.cwd(), 'package.json'))
    console.log('- Node version:', process.version)
    console.log('- Next.js version:', packageJson.dependencies.next)
    console.log('- Supabase version:', packageJson.dependencies['@supabase/supabase-js'])
  } catch (error) {
    console.error('❌ Không thể đọc thông tin version:', error)
  }
}

// Chạy script
fixAuthIssues().catch(console.error)
