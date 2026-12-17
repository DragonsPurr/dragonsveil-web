'use client';

import type { ShopCategoryNavItem } from '@/app/lib/shop-types';
import type { NavSocialLink } from '@/app/lib/site-settings';
import { Navigation } from '@/components/Navigation';
import { Footer } from '@/components/Footer';
import { CartProvider } from '@/components/shop/CartProvider';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const ShopSubNav = dynamic(
  () =>
    import('@/components/shop/ShopSubNav').then((mod) => ({ default: mod.ShopSubNav })),
);

type LayoutSwitcherProps = {
  children: ReactNode;
  shopCategories?: ShopCategoryNavItem[];
  socialLinks?: NavSocialLink[];
};

export function LayoutSwitcher({
  children,
  shopCategories = [],
  socialLinks = [],
}: LayoutSwitcherProps) {
  const pathname = usePathname();
  const isStudio = pathname?.startsWith('/studio');
  const isShop = pathname?.startsWith('/shop');
  const isHome = pathname === '/';

  if (isStudio) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col">
        {children}
      </div>
    );
  }

  const siteChrome = (
    <>
      <header className="sticky top-0 z-50 w-full shrink-0">
        <Navigation embedded={isShop} socialLinks={socialLinks} />
        {isShop ? (
          <ShopSubNav categories={shopCategories} />
        ) : null}
      </header>
      <main
        className={
          isHome
            ? 'dp-main-content dp-home-content flex-1 min-h-0'
            : 'dp-main-content'
        }
      >
        <div
          className={
            isHome
              ? 'w-full max-w-7xl mx-auto h-full flex items-center justify-center min-h-0'
              : // Pages are centred vertically when short; `data-align="top"` inside one pins it to the top.
                'w-full max-w-7xl mx-auto has-data-[align=top]:self-start'
          }
        >
          {children}
        </div>
      </main>
      <Footer />
    </>
  );

  if (isHome) {
    return (
      <div className="flex flex-col h-dvh overflow-hidden">{siteChrome}</div>
    );
  }

  return isShop ? <CartProvider>{siteChrome}</CartProvider> : siteChrome;
}
