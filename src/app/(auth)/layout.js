import { Brand, MockDataStrip } from '@/components/layout/Brand';

/** Signed-out screens: full-bleed on phones, a centred card from sm up. */
export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface sm:bg-bg">
      <MockDataStrip />
      <main className="flex flex-1 flex-col sm:items-center sm:justify-center sm:px-6 sm:py-10">
        <div className="flex w-full flex-1 flex-col px-5 pt-8 pb-10 sm:max-w-md sm:flex-none sm:rounded-2xl sm:border sm:border-border sm:bg-surface sm:p-8 sm:shadow-card">
          <div className="mb-8 flex items-center">
            <Brand />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
