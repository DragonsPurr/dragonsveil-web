import type { SanityImageSource } from '@sanity/image-url';

const DRAFT_PREFIX = 'drafts.';

/** Every draft and published portfolio item. Content release versions are left alone. */
export const BATCH_ITEMS_GROQ = `
  *[_type == "portfolioItem" && !(_id in path("versions.**"))] | order(_createdAt desc) {
    _id, title, image, medium, nsfw
  }
`;

export interface PortfolioDoc {
  _id: string;
  title?: string | null;
  image?: SanityImageSource | null;
  medium?: string | null;
  nsfw?: boolean | null;
}

export interface BatchItem {
  /** Published ID, shared by the draft and published versions. */
  id: string;
  /** The versions that exist, i.e. the documents an edit has to patch. */
  docIds: string[];
  title: string;
  image: SanityImageSource | null;
  medium: string | null;
  nsfw: boolean;
  published: boolean;
}

/** Merges draft and published versions into one row each, showing the draft's values like the Studio does. */
export function toBatchItems(docs: PortfolioDoc[]): BatchItem[] {
  const groups = new Map<string, PortfolioDoc[]>();
  for (const doc of docs) {
    const id = doc._id.startsWith(DRAFT_PREFIX) ? doc._id.slice(DRAFT_PREFIX.length) : doc._id;
    groups.set(id, [...(groups.get(id) ?? []), doc]);
  }
  return Array.from(groups, ([id, versions]) => {
    const shown = versions.find((doc) => doc._id !== id) ?? versions[0];
    return {
      id,
      docIds: versions.map((doc) => doc._id),
      title: shown.title || 'Untitled',
      image: shown.image ?? null,
      medium: shown.medium ?? null,
      nsfw: shown.nsfw ?? false,
      published: versions.some((doc) => doc._id === id),
    };
  });
}

/** Fields to change. An omitted field is left as it is; `medium: null` removes the art type. */
export interface BatchChanges {
  medium?: string | null;
  nsfw?: boolean;
}

export interface BatchPatch {
  set?: Record<string, string | boolean>;
  unset?: string[];
}

export function toPatch({ medium, nsfw }: BatchChanges): BatchPatch {
  const set: Record<string, string | boolean> = {};
  if (medium) set.medium = medium;
  if (nsfw !== undefined) set.nsfw = nsfw;
  return {
    ...(Object.keys(set).length > 0 && { set }),
    ...(medium === null && { unset: ['medium'] }),
  };
}
