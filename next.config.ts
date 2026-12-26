import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import withSerwistInit from '@serwist/next';
import type {NextConfig} from 'next';

/**
 * Files in public/ the game needs offline. Sounds are handled in src/app/sw.ts.
 * The large logo and install icons are left out to save children's data.
 */
const OFFLINE_FILES = ['/brand/elephant.webp', '/favicon-32.png', '/favicon-48.png', '/icon-192.png', '/manifest.json'].map(url => ({
  url,
  revision: createHash('md5').update(readFileSync(`public${url}`)).digest('hex'),
}));

/** Builds public/sw.js, which lets the game open without internet. Off in development. */
const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
  // Keep children playing: do not reload the page when the connection comes back.
  reloadOnOnline: false,
  additionalPrecacheEntries: [{ url: '/', revision: process.env.VERCEL_GIT_COMMIT_SHA ?? randomUUID() }, ...OFFLINE_FILES],
  // The admin side needs internet, so it is not kept.
  exclude: [/\/app\/admin\//, /\.map$/, /-manifest\.js(on)?$/, /_buildManifest\.js$/, /_ssgManifest\.js$/],
});

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default withSerwist(nextConfig);
