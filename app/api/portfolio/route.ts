import { sanityClient, urlFor, isSanityConfigured } from '@/app/lib/sanity';
import { AGE_GATE_COOKIE } from '@/app/lib/age-gate-cookie';
import { isPortfolioMedium } from '@/app/lib/portfolio-mediums';
import type { NextRequest } from 'next/server';

const PER_PAGE = 18;

// Items without the field are SFW; `nsfw == $nsfw` alone would drop them from the public gallery.
const PORTFOLIO_FILTER = `_type == "portfolioItem" && coalesce(nsfw, false) == $nsfw && ($medium == null || medium == $medium)`;

const PORTFOLIO_GROQ = `
  count(*[${PORTFOLIO_FILTER}])
`;

const PORTFOLIO_PAGE_GROQ = `
  *[${PORTFOLIO_FILTER}] | order(_createdAt desc) [$start...$end] {
    _id,
    title,
    description,
    url,
    "image": image
  }
`;

interface PortfolioItem {
  _id: string;
  title?: string | null;
  description?: string | null;
  url?: string | null;
  image?: unknown;
}

/**
 * GET /api/portfolio?page=1[&medium=canvas-wall-art][&nsfw=1]
 * Returns paginated portfolio items from Sanity (type: portfolioItem). Without `nsfw=1` only SFW
 * items are returned; with it only NSFW items, and only to visitors who passed the age gate.
 * `medium` limits the results to one art type (see `portfolio-mediums.ts`).
 * Requires NEXT_PUBLIC_SANITY_PROJECT_ID and NEXT_PUBLIC_SANITY_DATASET.
 */
export async function GET(request: NextRequest) {
  if (!isSanityConfigured()) {
    return Response.json(
      { error: 'Sanity is not configured. Set NEXT_PUBLIC_SANITY_PROJECT_ID (and optionally NEXT_PUBLIC_SANITY_DATASET).' },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const nsfw = searchParams.get('nsfw') === '1';
  if (nsfw && request.cookies.get(AGE_GATE_COOKIE)?.value !== '1') {
    return Response.json({ error: 'Please confirm you are 18 or older to view this gallery.' }, { status: 403 });
  }
  const medium = searchParams.get('medium') || null;
  if (medium && !isPortfolioMedium(medium)) {
    return Response.json({ error: 'Unknown art type.' }, { status: 400 });
  }
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const start = (page - 1) * PER_PAGE;
  const end = start + PER_PAGE;

  try {
    const [total, items] = await Promise.all([
      sanityClient.fetch<number>(PORTFOLIO_GROQ, { nsfw, medium }),
      sanityClient.fetch<PortfolioItem[]>(PORTFOLIO_PAGE_GROQ, { start, end, nsfw, medium }),
    ]);

    const pages = Math.ceil((total || 0) / PER_PAGE) || 1;
    const photos = (items || []).map((item) => {
      const image = item.image;
      const imageUrl = image ? urlFor(image) : null;
      return {
        id: item._id,
        title: item.title || '',
        description: item.description || '',
        url: item.url || null,
        urlMedium: imageUrl ? imageUrl.width(500).url() : null,
        urlLarge: imageUrl ? imageUrl.width(640).url() : null,
        urlModal: imageUrl ? imageUrl.width(1200).url() : null,
      };
    });

    return Response.json({
      photos,
      page,
      pages,
      total: total || 0,
      perPage: PER_PAGE,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch portfolio from Sanity';
    return Response.json(
      { error: message },
      { status: 502 }
    );
  }
}
