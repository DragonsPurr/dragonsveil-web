'use client';

import { useState, useEffect, useCallback } from 'react';
import Image, { getImageProps } from 'next/image';
import { PORTFOLIO_MEDIUMS, type PortfolioMedium } from '@/app/lib/portfolio-mediums';

const PHOTOS_PER_PAGE = 18;

interface PortfolioPhoto {
  id: string;
  title: string;
  description: string;
  url: string | null;
  urlMedium: string | null;
  urlLarge: string | null;
  urlModal: string | null;
}

/**
 * Size props for the slideshow image. `sizes` matches the modal's `max-w-4xl`
 * (56rem = 896px) so the optimizer is asked for a variant near the rendered size
 * instead of the 3840px one a bare `width={1200}` picks on 2x screens. Grid
 * prefetching uses the same props so it warms exactly the URL the modal requests.
 */
const MODAL_IMAGE_SIZE = {
  width: 1200,
  height: 800,
  sizes: '(min-width: 928px) 896px, calc(100vw - 2rem)',
} as const;

function modalImageSrc(photo: PortfolioPhoto): string {
  return photo.urlModal ?? photo.urlLarge ?? photo.urlMedium ?? '';
}

/** How many photos either side of the current one the slideshow preloads. */
const SLIDESHOW_PRELOAD = 2;

/** The current photo with its neighbours, in page order. */
function slideshowWindow<T>(photos: T[], index: number): T[] {
  if (index < 0) return [];
  return photos.slice(Math.max(0, index - SLIDESHOW_PRELOAD), index + SLIDESHOW_PRELOAD + 1);
}

/** Starts fetching a photo's slideshow image so opening it is instant. */
function prefetchModalImage(photo: PortfolioPhoto) {
  const src = modalImageSrc(photo);
  if (!src || typeof window === 'undefined') return;
  const { props } = getImageProps({ src, alt: '', ...MODAL_IMAGE_SIZE });
  const img = new window.Image();
  if (props.sizes) img.sizes = props.sizes;
  if (props.srcSet) img.srcset = props.srcSet;
  img.src = props.src;
}

interface PortfolioData {
  photos: PortfolioPhoto[];
  page: number;
  pages: number;
  total: number;
}

const FILTERS: readonly { value: PortfolioMedium | null; title: string }[] = [
  { value: null, title: 'All' },
  ...PORTFOLIO_MEDIUMS,
];

type PortfolioGalleryProps = {
  /** Show the age-gated NSFW items instead of the public ones. */
  nsfw?: boolean;
};

export function PortfolioGallery({ nsfw = false }: PortfolioGalleryProps) {
  const [data, setData] = useState<PortfolioData>({ photos: [], page: 1, pages: 0, total: 0 });
  const [page, setPage] = useState(1);
  const [medium, setMedium] = useState<PortfolioMedium | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalPhoto, setModalPhoto] = useState<PortfolioPhoto | null>(null);

  useEffect(() => {
    // Set on cleanup so a slow response for a previous filter or page can't replace the current one.
    let stale = false;
    setLoading(true);
    setError(null);
    fetch(`/api/portfolio?page=${page}${medium ? `&medium=${medium}` : ''}${nsfw ? '&nsfw=1' : ''}`)
      .then((res) => {
        if (!res.ok) return res.json().then((body: { error?: string }) => Promise.reject(new Error(body.error || res.statusText)));
        return res.json();
      })
      .then((body: PortfolioData) => {
        if (!stale) setData(body);
      })
      .catch((err: Error) => {
        if (!stale) setError(err.message);
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [page, medium, nsfw]);

  const selectMedium = (next: PortfolioMedium | null) => {
    setMedium(next);
    setPage(1);
  };

  const closeModal = useCallback(() => setModalPhoto(null), []);

  const currentIndex = modalPhoto ? data.photos.findIndex((p) => p.id === modalPhoto.id) : -1;
  const hasPrevPhoto = currentIndex > 0;
  const hasNextPhoto = currentIndex >= 0 && currentIndex < data.photos.length - 1;
  const goToPrev = useCallback(() => {
    if (!hasPrevPhoto) return;
    setModalPhoto(data.photos[currentIndex - 1]);
  }, [data.photos, currentIndex, hasPrevPhoto]);
  const goToNext = useCallback(() => {
    if (!hasNextPhoto) return;
    setModalPhoto(data.photos[currentIndex + 1]);
  }, [data.photos, currentIndex, hasNextPhoto]);

  useEffect(() => {
    if (!modalPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
      if (e.key === 'ArrowLeft') goToPrev();
      if (e.key === 'ArrowRight') goToNext();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [modalPhoto, closeModal, goToPrev, goToNext]);

  const hasPrev = page > 1;
  const hasNext = page < data.pages;

  const cellClass =
    'block w-full min-w-0 aspect-square overflow-hidden rounded-lg bg-gray-800/60 focus:outline-hidden focus:ring-2 focus:ring-red-600 focus:ring-offset-2 focus:ring-offset-black cursor-pointer';

  return (
    // Top-aligned so the filters stay put when a short result set would otherwise be centred.
    <div className="container mx-auto" data-align="top">
      <div className="mb-8 flex flex-wrap justify-center gap-3" role="group" aria-label="Filter by art type">
        {FILTERS.map(({ value, title }) => (
          <button
            key={title}
            type="button"
            onClick={() => selectMedium(value)}
            aria-pressed={medium === value}
            className={`rounded-full border px-4 py-1.5 font-cinzel text-base transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-(--dv-light-purple) focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
              medium === value
                ? 'border-(--dv-dark-purple) bg-(--dv-dark-purple) text-white'
                : 'border-(--dv-gray-600) text-gray-300 hover:border-(--dv-light-purple) hover:text-white'
            }`}
          >
            {title}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 rounded-lg bg-red-900/50 border border-red-700 px-4 py-3 text-red-200" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4 min-h-[300px] place-items-center">
          {Array.from({ length: PHOTOS_PER_PAGE }).map((_, i) => (
            <div
              key={i}
              className="w-full aspect-square max-w-sm rounded-lg bg-gray-800/60 animate-pulse"
              aria-hidden
            />
          ))}
        </div>
      ) : !error && data.photos.length === 0 ? (
        <p className="dp-body-text text-center">Nothing here yet — check back soon.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4 min-w-0">
          {data.photos.map((photo) => (
            <figure key={photo.id} className="min-w-0">
              <button
                type="button"
                onClick={() => setModalPhoto(photo)}
                onPointerEnter={() => prefetchModalImage(photo)}
                onFocus={() => prefetchModalImage(photo)}
                className={`${cellClass} p-0 border-0 text-left`}
                aria-label={photo.title ? `View ${photo.title}` : 'View portfolio image'}
              >
                <Image
                  src={photo.urlMedium ?? ''}
                  alt={photo.title || 'Portfolio image'}
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  width={500}
                  height={500}
                />
              </button>
              {photo.title && (
                <figcaption className="mt-1.5 text-center">
                  <button
                    type="button"
                    onClick={() => setModalPhoto(photo)}
                    className="font-cormorant_garamond text-lg text-gray-300 hover:text-red-600 transition-colors focus:outline-hidden focus:underline w-full"
                  >
                    {photo.title}
                  </button>
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      )}

      {!loading && !error && data.pages > 1 && (
        <nav
          className="mt-8 flex flex-wrap items-center justify-center gap-4"
          aria-label="Portfolio pagination"
        >
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={!hasPrev}
            className="dp-form-button"
            aria-label="Previous page"
          >
            Previous
          </button>
          <span className="font-cormorant_garamond text-xl text-white">
            Page {data.page} of {data.pages}
            {data.total > 0 && ` (${data.total} photos)`}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
            disabled={!hasNext}
            className="dp-form-button"
            aria-label="Next page"
          >
            Next
          </button>
        </nav>
      )}

      {modalPhoto && (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- overlay: close button + Escape handle interaction
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90"
          onClick={closeModal}
          onKeyDown={(e) => e.key === 'Escape' && closeModal()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          aria-describedby="modal-description"
          tabIndex={-1}
        >
          <div
            className="relative max-w-4xl w-full max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
            role="presentation"
          >
            <button
              type="button"
              onClick={closeModal}
              className="absolute -top-10 right-0 text-white hover:text-red-500 text-2xl font-bold z-10"
              aria-label="Close modal"
            >
              ×
            </button>
            {hasPrevPhoto && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goToPrev(); }}
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-12 h-12 flex items-center justify-center text-white bg-black/60 hover:bg-red-800 rounded-r-md text-2xl font-bold"
                aria-label="Previous image"
              >
                ‹
              </button>
            )}
            {hasNextPhoto && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goToNext(); }}
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-12 h-12 flex items-center justify-center text-white bg-black/60 hover:bg-red-800 rounded-l-md text-2xl font-bold"
                aria-label="Next image"
              >
                ›
              </button>
            )}
            <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden bg-gray-900">
              {/*
                The photos either side are rendered too, hidden and loaded eagerly,
                each keyed by id. Flipping turns an already-loaded <img> visible instead of
                swapping the src of one element and waiting for the network.
              */}
              {slideshowWindow(data.photos, currentIndex).map((photo) => {
                const isCurrent = photo.id === modalPhoto.id;
                return (
                  <Image
                    key={photo.id}
                    src={modalImageSrc(photo)}
                    alt={photo.title || 'Portfolio image'}
                    className={isCurrent ? 'w-full h-auto max-h-[70vh] object-contain' : 'hidden'}
                    aria-hidden={isCurrent ? undefined : true}
                    data-slide={isCurrent ? 'current' : 'adjacent'}
                    loading="eager"
                    fetchPriority={isCurrent ? 'high' : 'low'}
                    {...MODAL_IMAGE_SIZE}
                  />
                );
              })}
            </div>
            <div className="mt-4 px-2 text-white">
              {modalPhoto.title && (
                <h2 id="modal-title" className="font-cinzel_decorative text-xl text-red-600 mb-1">
                  {modalPhoto.title}
                </h2>
              )}
              {modalPhoto.description && (
                <p id="modal-description" className="font-cormorant_garamond text-lg text-gray-200">
                  {modalPhoto.description}
                </p>
              )}
              {modalPhoto.url && (
                <a
                  href={modalPhoto.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block font-cinzel text-red-600 hover:text-red-500"
                >
                  View project →
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
