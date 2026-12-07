import { isAgeConfirmed } from '@/app/lib/age-gate';
import { siteInfo } from '@/app/lib/constants';
import { AgeGate } from '@/components/AgeGate';
import { PortfolioGallery } from '@/components/PortfolioGallery';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  // The portfolio layout's plain title stops the root title template, so add the site name here.
  title: { absolute: `NSFW Portfolio | ${siteInfo.name}` },
  description: "Adult artwork from Dragon's Veil Productions. 18+ only.",
  robots: { index: false, follow: false },
};

export default async function NsfwPortfolioPage() {
  if (!(await isAgeConfirmed())) return <AgeGate leaveHref="/portfolio" />;

  return (
    <div className="w-full">
      <p className="mb-6">
        <Link href="/portfolio" className="dp-link font-cinzel text-lg">
          ← Main portfolio
        </Link>
      </p>
      <PortfolioGallery nsfw />
    </div>
  );
}
