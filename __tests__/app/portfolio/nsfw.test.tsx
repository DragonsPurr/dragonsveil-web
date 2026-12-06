import { render, screen } from '@testing-library/react';
import NsfwPortfolioPage from '@/app/portfolio/nsfw/page';

jest.mock('@/app/lib/age-gate', () => ({ isAgeConfirmed: jest.fn() }));
jest.mock('@/app/lib/age-gate-actions', () => ({ confirmAge: jest.fn() }));
jest.mock('@/components/PortfolioGallery', () => ({
  PortfolioGallery: ({ nsfw }: { nsfw?: boolean }) => <div>gallery nsfw={String(nsfw)}</div>,
}));

const { isAgeConfirmed } = jest.requireMock<{ isAgeConfirmed: jest.Mock }>('@/app/lib/age-gate');

describe('NSFW portfolio', () => {
  beforeEach(() => isAgeConfirmed.mockReset());

  it('shows the age gate and no gallery until the visitor confirms', async () => {
    isAgeConfirmed.mockResolvedValue(false);
    render(await NsfwPortfolioPage());
    expect(screen.getByRole('heading', { name: /adults only/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /18 or older/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /take me back/i })).toHaveAttribute('href', '/portfolio');
    expect(screen.queryByText(/gallery/)).not.toBeInTheDocument();
  });

  it('shows the NSFW gallery after confirmation', async () => {
    isAgeConfirmed.mockResolvedValue(true);
    render(await NsfwPortfolioPage());
    expect(screen.getByText('gallery nsfw=true')).toBeInTheDocument();
  });
});
