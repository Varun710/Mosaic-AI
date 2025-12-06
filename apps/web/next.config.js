/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  transpilePackages: ['@mosaic-ai/ast', '@mosaic-ai/shared'],
};

module.exports = nextConfig;

