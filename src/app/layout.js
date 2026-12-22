import './globals.css';

import { Archivo, Fraunces, Poppins } from 'next/font/google';

import { sidebarScript } from '@/lib/sidebar/constants';
import { themeScript } from '@/lib/theme/constants';

import { Providers } from './providers';

// Brand fonts (docs/design-system.md#fonts): Archivo and Fraunces from the client's style
// guide, Poppins for numbers. Weights 400 and 500 only. Each one exposes a CSS variable
// that globals.css builds the font tokens from.
const archivo = Archivo({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-archivo', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-fraunces', display: 'swap' });
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-poppins', display: 'swap' });

export const metadata = {
  title: { default: 'BBEW Admin', template: '%s · BBEW Admin' },
  description: 'BBEW electrical wholesale administration',
  robots: { index: false, follow: false },
};

// theme-color is not set here: it depends on the user's saved theme, so the inline
// theme script creates and updates that meta tag (src/lib/theme/constants.js).
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: the inline scripts set data-theme (and data-sidebar) on <html> before
    // React hydrates, so the DOM intentionally differs from the server HTML here.
    <html lang="en-GB" className={`${archivo.variable} ${fraunces.variable} ${poppins.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: sidebarScript }} />
      </head>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
