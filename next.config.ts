import type { NextConfig } from 'next';
const config: NextConfig = {
  output: 'standalone',
  async headers() {
    return [{source:'/:path*',headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(self), geolocation=()'},
    ]}];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.GAME_API_URL || 'http://127.0.0.1:2567'}/api/:path*` }];
  },
};
export default config;
