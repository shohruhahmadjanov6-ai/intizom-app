/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  // Yuklangan fayllar va SQLite baza DATA_DIR da turadi, katalog esa loyiha ichida
  outputFileTracingIncludes: { '/api/[...path]': ['./catalog/**'] },
};
export default nextConfig;
