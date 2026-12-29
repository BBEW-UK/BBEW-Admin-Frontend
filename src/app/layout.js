import './globals.css';

import { Archivo, Fraunces } from 'next/font/google';

import { sidebarScript } from '@/lib/sidebar/constants';
import { themeScript } from '@/lib/theme/constants';

import { Providers } from './providers';

// Brand fonts (docs/design-system.md#fonts), from the client's admin review: Fraunces Bold
// for page titles, section headings, figures and money; Archivo for everything else. Both
// load as variable fonts so the exact weights (450, 650 and 700) render, and Fraunces adds its optical-size axis for large titles. Each exposes a CSS variable that
// globals.css builds the font tokens from.
const archivo = Archivo({ subsets: ['latin'], variable: '--font-archivo', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], axes: ['opsz'], variable: '--font-fraunces', display: 'swap' });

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
    <html lang="en-GB" className={`${archivo.variable} ${fraunces.variable} h-full antialiased`} suppressHydrationWarning>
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
