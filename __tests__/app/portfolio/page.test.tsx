import { act, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import Portfolio from '@/app/portfolio/page';

describe('Portfolio page', () => {
  const mockPhotosResponse = {
    photos: [
      {
        id: '1',
        title: 'Test photo',
        description: 'A test description',
        url: 'https://example.com/project',
        urlMedium: 'https://example.com/1_m.jpg',
        urlLarge: 'https://example.com/1_z.jpg',
        urlModal: 'https://example.com/1_modal.jpg',
      },
    ],
    page: 1,
    pages: 2,
    total: 10,
    perPage: 18,
  };

  beforeEach(() => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockPhotosResponse),
      })
    ) as jest.Mock;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('fetches photos from the API and displays them', async () => {
    render(<Portfolio />);
    await waitFor(() => {
      expect(screen.getByAltText('Test photo')).toBeInTheDocument();
    });
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/portfolio?page=1'));
  });

  it('shows pagination when there are multiple pages', async () => {
    render(<Portfolio />);
    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /previous page/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next page/i })).toBeInTheDocument();
  });

  it('clicking a photo opens modal with larger image and description', async () => {
    render(<Portfolio />);
    await waitFor(() => {
      expect(screen.getByAltText('Test photo')).toBeInTheDocument();
    });
    const photoButton = screen.getByRole('button', { name: /view test photo/i });
    fireEvent.click(photoButton);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Test photo' })).toBeInTheDocument();
    expect(within(dialog).getByText('A test description')).toBeInTheDocument();
  });

  it('modal shows View project link when photo has url', async () => {
    render(<Portfolio />);
    await waitFor(() => {
      expect(screen.getByAltText('Test photo')).toBeInTheDocument();
    });
    const photoButton = screen.getByRole('button', { name: /view test photo/i });
    fireEvent.click(photoButton);
    const projectLink = screen.getByRole('link', { name: /view project/i });
    expect(projectLink).toHaveAttribute('href', 'https://example.com/project');
    expect(projectLink).toHaveAttribute('target', '_blank');
  });

  describe('art type filters', () => {
    it('offers All plus each art type, with All selected', async () => {
      render(<Portfolio />);
      await screen.findByAltText('Test photo');
      const group = screen.getByRole('group', { name: /filter by art type/i });
      expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
        'All', 'Canvas/Wall Art', 'Masquerade Masks', 'Jewelry', 'Miscellaneous',
      ]);
      expect(within(group).getByRole('button', { pressed: true })).toHaveTextContent('All');
    });

    it('fetches the chosen type from page 1, and All clears it', async () => {
      render(<Portfolio />);
      fireEvent.click(await screen.findByRole('button', { name: /next page/i }));
      await waitFor(() => expect(fetch).toHaveBeenLastCalledWith('/api/portfolio?page=2'));

      fireEvent.click(screen.getByRole('button', { name: 'Masquerade Masks' }));
      await waitFor(() => expect(fetch).toHaveBeenLastCalledWith('/api/portfolio?page=1&medium=masquerade-masks'));
      expect(screen.getByRole('button', { name: 'Masquerade Masks' })).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(screen.getByRole('button', { name: 'All' }));
      await waitFor(() => expect(fetch).toHaveBeenLastCalledWith('/api/portfolio?page=1'));
      await screen.findByAltText('Test photo');
    });

    it('ignores a slow response for a filter that is no longer selected', async () => {
      const respond: Record<string, () => void> = {};
      global.fetch = jest.fn(
        (url: string) =>
          new Promise((resolve) => {
            respond[url] = () =>
              resolve({
                ok: true,
                json: () =>
                  Promise.resolve({ ...mockPhotosResponse, photos: [{ ...mockPhotosResponse.photos[0], title: url }] }),
              });
          })
      ) as jest.Mock;
      render(<Portfolio />);
      fireEvent.click(screen.getByRole('button', { name: 'Miscellaneous' }));
      const current = '/api/portfolio?page=1&medium=miscellaneous';
      await act(async () => respond[current]());
      await act(async () => respond['/api/portfolio?page=1']());
      expect(screen.getByAltText(current)).toBeInTheDocument();
      expect(screen.queryByAltText('/api/portfolio?page=1')).not.toBeInTheDocument();
    });
  });

  describe('slideshow', () => {
    const photo = (n: number) => ({
      id: String(n),
      title: `Photo ${n}`,
      description: '',
      url: null,
      urlMedium: `https://example.com/${n}_m.jpg`,
      urlLarge: null,
      urlModal: `https://example.com/${n}_modal.jpg`,
    });
    const photos = [1, 2, 3, 4, 5, 6].map(photo);

    beforeEach(() => {
      global.fetch = jest.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ photos, page: 1, pages: 1, total: photos.length, perPage: 18 }),
        })
      ) as jest.Mock;
    });

    const openPhoto = async (title: string) => {
      render(<Portfolio />);
      await waitFor(() => expect(screen.getByAltText(title)).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: `View ${title}` }));
      return screen.getByRole('dialog');
    };
    const slides = (dialog: HTMLElement) =>
      Array.from(dialog.querySelectorAll<HTMLImageElement>('img[data-slide]'));
    const current = (dialog: HTMLElement) =>
      dialog.querySelector<HTMLImageElement>('img[data-slide="current"]');

    it('preloads up to two photos either side of the current one, eagerly', async () => {
      const dialog = await openPhoto('Photo 3');
      expect(slides(dialog).map((img) => img.alt)).toEqual([
        'Photo 1', 'Photo 2', 'Photo 3', 'Photo 4', 'Photo 5',
      ]);
      for (const img of slides(dialog)) expect(img).toHaveAttribute('loading', 'eager');
      expect(current(dialog)).toHaveAttribute('alt', 'Photo 3');
      expect(current(dialog)).toHaveAttribute('fetchpriority', 'high');
      const adjacent = slides(dialog).filter((img) => img !== current(dialog));
      for (const img of adjacent) {
        expect(img).toHaveAttribute('aria-hidden', 'true');
        expect(img).toHaveClass('hidden');
      }
    });

    it('lets the browser pick a variant by rendered width instead of a fixed 1x/2x pair', async () => {
      // Without `sizes`, width={1200} gives a "1x, 2x" srcset whose 2x entry is the
      // 3840px variant. With `sizes`, the srcset uses width descriptors.
      const dialog = await openPhoto('Photo 1');
      const img = current(dialog)!;
      expect(img).toHaveAttribute('sizes', expect.stringContaining('896px'));
      expect(img.getAttribute('srcset')).toMatch(/ 1920w/);
      expect(img.getAttribute('srcset')).not.toMatch(/ 2x/);
    });

    it('flipping shows the already-loaded neighbour element instead of swapping src', async () => {
      const dialog = await openPhoto('Photo 3');
      const preloadedNext = slides(dialog).find((img) => img.alt === 'Photo 4')!;
      fireEvent.click(within(dialog).getByRole('button', { name: 'Next image' }));
      expect(current(dialog)).toBe(preloadedNext);
      expect(within(dialog).getByRole('heading', { name: 'Photo 4' })).toBeInTheDocument();

      const preloadedPrev = slides(dialog).find((img) => img.alt === 'Photo 3')!;
      fireEvent.keyDown(document, { key: 'ArrowLeft' });
      expect(current(dialog)).toBe(preloadedPrev);
    });

    it('preloads only what exists at the ends of the page', async () => {
      const dialog = await openPhoto('Photo 6');
      expect(slides(dialog).map((img) => img.alt)).toEqual(['Photo 4', 'Photo 5', 'Photo 6']);
      expect(within(dialog).queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument();
    });
  });
});
