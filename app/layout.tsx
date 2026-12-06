import { Analytics } from "@vercel/analytics/next"
import { getImageProps } from 'next/image';
import Script from 'next/script';
import { preload } from 'react-dom';
import { LayoutSwitcher } from './LayoutSwitcher';
import { listShopCategories } from './lib/shop';
import { logoTypes, siteInfo } from './lib/constants';
import { getSiteSettingsSocialLinks } from './lib/site-settings';
import type { Metadata } from 'next';
import {
  Cinzel_Decorative,
  Cinzel,
  Cormorant_Garamond,
} from 'next/font/google';
import './globals.css';
import type { CSSProperties, ReactNode } from 'react';

const cinzelDecorative = Cinzel_Decorative({
  weight: ['400', '700', '900'],
  subsets: ['latin'],
  variable: '--font-cinzel-decorative',
});
const cinzel = Cinzel({
  weight: ['400', '500', '600', '700', '800', '900'],
  subsets: ['latin'],
  variable: '--font-cinzel',
});
const cormorant = Cormorant_Garamond({
  weight: ['300', '400', '500', '600', '700'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-cormorant',
});

export const viewport = {
  themeColor: '#000000',
};

export const metadata: Metadata = {
  metadataBase: new URL(siteInfo.url),
  title: {
    default: siteInfo.name,
    template: `%s | ${siteInfo.name}`,
  },
  description: siteInfo.description,
  openGraph: {
    type: 'website',
    siteName: siteInfo.name,
    title: siteInfo.name,
    description: siteInfo.description,
    images: [
      {
        url: logoTypes.square_for_dark_bkgds,
        alt: siteInfo.name,
      },
    ],
  },
  icons: {
    icon: logoTypes.favicon,
    apple: logoTypes.favicon,
  },
};

// Pages are cached and re-rendered at most once a minute (Sanity and the Stripe catalogue are
// cached for 60 s too). The Stripe webhook expires catalogue pages sooner when products change.
export const revalidate = 60;

/**
 * The page background, served through the image optimizer (WebP, ~50 KB instead of a 730 KB PNG)
 * and preloaded, because it is the largest paint on most pages.
 */
function backgroundImageUrl(): string {
  const { props } = getImageProps({
    src: logoTypes.publication_banner,
    alt: '',
    width: 1500,
    height: 844,
  });
  // srcSet is "<1x url> 1x, <2x url> 2x"; the source is only 1500 px wide, so 1x is enough.
  return props.srcSet?.split(' ')[0] ?? props.src;
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Loaded for every page so the layout never reads request headers (which would make every
  // page dynamic and uncacheable). The catalogue is cached, so this is cheap.
  const [shopCategories, socialLinks] = await Promise.all([
    listShopCategories(),
    getSiteSettingsSocialLinks(),
  ]);
  const backgroundImage = backgroundImageUrl();
  preload(backgroundImage, { as: 'image', fetchPriority: 'high' });

  return (
    <html
      lang="en"
      className={`bg-black ${cinzelDecorative.variable} ${cinzel.variable} ${cormorant.variable}`}
      style={
        {
          '--dp-main-content-bg-image': `url("${backgroundImage}")`,
        } as CSSProperties
      }
    >
      <body className="bg-black text-white min-h-screen flex flex-col">
        <Script id="gtag-init" strategy="beforeInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            window.gtag = gtag;
          `}
        </Script>
        <LayoutSwitcher
          shopCategories={shopCategories}
          socialLinks={socialLinks}
        >
          {children}
        </LayoutSwitcher>
        <Analytics />
      </body>
    </html>
  );
}
