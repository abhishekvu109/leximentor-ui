/** @type {import('next').NextConfig} */
const nextConfig = {
    output: "standalone",
    async rewrites() {
        return [
            {
                source: '/api/fitmate/:path*',
                destination: 'http://localhost:9393/api/fitmate/:path*',
            },
            {
                source: '/api/wealth/:path*',
                destination: 'http://localhost:1616/api/wealth/:path*',
            },
            {
                source: '/api/llm/:path*',
                destination: 'http://192.168.1.90:31435/api/v2/llm/:path*',
            },
            {
                source: '/api/:path*',
                destination: 'http://192.168.1.90:31372/api/:path*',
            },
        ];
    },
    async redirects() {
        return [
            {
                source: '/',
                destination: '/cashflow',
                permanent: true,
            },
        ];
    },
    webpack: (config, { dev, isServer }) => {
        if (dev && !isServer) {
            config.watchOptions = {
                poll: 1000,
                aggregateTimeout: 300,
            };
        }
        return config;
    },
};

export default nextConfig;
