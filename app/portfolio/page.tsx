import { PortfolioGallery } from '@/components/PortfolioGallery';
import Link from 'next/link';

export default function Portfolio() {
  return (
    <div className="w-full">
      <PortfolioGallery />
      <p className="mt-10 text-center">
        <Link href="/portfolio/nsfw" className="dp-link font-cinzel text-lg">
          NSFW gallery (18+) →
        </Link>
      </p>
    </div>
  );
}
