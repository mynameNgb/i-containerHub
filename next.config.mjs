
export default {
  experimental: {
    serverActions: true,
  },
  webpack: (config) => {
    config.externals = [...(config.externals || []), 'cache-manager'];
    return config;
  },
  images: {
    domains: ['localhost', 'uelfhngfhiirnxinvtbg.supabase.co'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'uelfhngfhiirnxinvtbg.supabase.co',
        pathname: '/storage/**',
      },
    ],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
}