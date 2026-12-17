import { PORTFOLIO_MEDIUMS } from '../../app/lib/portfolio-mediums';
import type { ReactNode } from 'react';

export const portfolioItem = {
  name: 'portfolioItem',
  title: 'Portfolio Item',
  type: 'document',
  fields: [
    {
      name: 'title',
      title: 'Title',
      type: 'string',
      description: 'Caption or title for the image (used as alt text).',
    },
    {
      name: 'image',
      title: 'Image',
      type: 'image',
      options: {
        hotspot: true,
      },
    },
    {
      name: 'description',
      title: 'Description',
      type: 'text',
      description: 'Description for the image (used as caption).',
    },
    {
      name: 'medium',
      title: 'Art type',
      type: 'string',
      options: {
        list: PORTFOLIO_MEDIUMS.map(({ value, title }) => ({ value, title })),
        layout: 'radio',
      },
      description: 'Which portfolio filter this appears under. Items without one only show under "All".',
    },
    {
      name: 'nsfw',
      title: 'NSFW',
      type: 'boolean',
      initialValue: false,
      description: 'Adult content: shown only in the age-gated NSFW gallery (/portfolio/nsfw), never in the main portfolio.',
    },
    {
      name: 'url',
      title: 'Project URL',
      type: 'url',
      description: 'Optional external link shown in the portfolio lightbox.',
    },
  ],
  preview: {
    select: { title: 'title', media: 'image', medium: 'medium', nsfw: 'nsfw' },
    prepare({
      title,
      media,
      medium,
      nsfw,
    }: {
      title?: string | null;
      media?: unknown;
      medium?: string | null;
      nsfw?: boolean | null;
    }) {
      const mediumTitle = PORTFOLIO_MEDIUMS.find(({ value }) => value === medium)?.title ?? 'No art type';
      return {
        title: title || 'Untitled',
        subtitle: nsfw ? `${mediumTitle} · NSFW` : mediumTitle,
        media: media as ReactNode,
      };
    },
  },
};
