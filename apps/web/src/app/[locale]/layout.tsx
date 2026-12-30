import localFont from 'next/font/local';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { apiGet, sampleCategories } from '@/lib/catalog';
import { currentCurrency } from '@/lib/currency';
import { ContentLandmark } from '@/components/content-landmark';
import { CookieBanner } from '@/components/cookie-banner';
import { FloatingWhatsApp } from '@/components/landing/effects';
import { WishlistNotice } from '@/components/wishlist-notice';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { StorefrontOnly } from '@/components/storefront-only';
import { TopBar } from '@/components/top-bar';
import { SiteSettingsProvider } from '@/components/site-settings';
import { getSiteSettings } from '@/lib/site';
import '../globals.css';

// Fonts ship with the app (src/fonts, SIL Open Font License), so a build never depends on
// downloading them from Google.
const plusJakartaSans = localFont({
  src: [
    {
      path: '../../fonts/plus-jakarta-sans-latin-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../fonts/plus-jakarta-sans-latin-500-normal.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../../fonts/plus-jakarta-sans-latin-600-normal.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: '../../fonts/plus-jakarta-sans-latin-700-normal.woff2',
      weight: '700',
      style: 'normal',
    },
    {
      path: '../../fonts/plus-jakarta-sans-latin-800-normal.woff2',
      weight: '800',
      style: 'normal',
    },
  ],
  variable: '--font-sans',
  display: 'swap',
});
const ibmPlexSansArabic = localFont({
  src: [
    {
      path: '../../fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../../fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: '../../fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  variable: '--font-arabic',
  display: 'swap',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    title: t('title'),
    description: t('description'),
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as 'en' | 'ar')) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  const [currency, categories, settings] = await Promise.all([
    currentCurrency(),
    apiGet<{ slug: string; group: string; name: { en: string; ar: string } }[]>(
      '/v1/catalog/categories',
    ),
    getSiteSettings(),
  ]);
  const navCategories = categories ?? sampleCategories();
  return (
    <html
      lang={locale}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className={`${plusJakartaSans.variable} ${ibmPlexSansArabic.variable}`}
    >
      <body>
        <NextIntlClientProvider messages={messages}>
          <SiteSettingsProvider value={settings}>
            <StorefrontOnly>
              <TopBar announcement={settings.announcement} locale={locale} />
              <SiteHeader categories={navCategories} currency={currency} />
            </StorefrontOnly>
            <ContentLandmark>{children}</ContentLandmark>
            <StorefrontOnly>
              <SiteFooter categories={navCategories} currency={currency} />
              <CookieBanner />
              <FloatingWhatsApp />
              <WishlistNotice />
            </StorefrontOnly>
          </SiteSettingsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
