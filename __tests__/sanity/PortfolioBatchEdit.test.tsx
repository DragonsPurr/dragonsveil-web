import { PortfolioBatchEdit } from '@/sanity/components/PortfolioBatchEdit';
import { ThemeProvider, ToastProvider } from '@sanity/ui';
import { buildTheme } from '@sanity/ui/theme';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const patch = jest.fn();
const commit = jest.fn();
const client = {
  withConfig: () => client,
  fetch: jest.fn(),
  transaction: () => ({ patch, commit }),
};
jest.mock('sanity', () => ({ useClient: () => client }));
jest.mock('@/sanity/lib/image', () => ({ urlFor: jest.fn() }));

// jsdom has no matchMedia, which @sanity/ui uses for its breakpoints.
window.matchMedia = jest.fn(() => ({
  matches: false,
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
})) as unknown as typeof window.matchMedia;

const theme = buildTheme();
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('PortfolioBatchEdit', () => {
  beforeEach(async () => {
    patch.mockReset();
    commit.mockReset().mockResolvedValue({});
    client.fetch.mockReset().mockResolvedValue([
      { _id: 'mask', title: 'Mask', medium: 'masquerade-masks' },
      { _id: 'ring', title: 'Ring' },
      { _id: 'drafts.ring', title: 'Ring' },
      { _id: 'nude', title: 'Nude', nsfw: true },
    ]);
    render(
      <ThemeProvider theme={theme}>
        <ToastProvider>
          <PortfolioBatchEdit />
        </ToastProvider>
      </ThemeProvider>,
    );
    await screen.findByLabelText('Ring');
  });

  it('patches the draft and published versions of the ticked items in one transaction', async () => {
    fireEvent.click(screen.getByLabelText('Ring'));
    choose('New art type', 'jewelry');
    fireEvent.click(screen.getByRole('button', { name: 'Apply to 1 item' }));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(patch.mock.calls).toEqual([
      ['ring', { set: { medium: 'jewelry' } }],
      ['drafts.ring', { set: { medium: 'jewelry' } }],
    ]);
    await waitFor(() => expect(client.fetch).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Updated 1 item')).toBeInTheDocument();
  });

  it('clears the selection when the filter changes, so hidden items are never edited', () => {
    fireEvent.click(screen.getByLabelText('Mask'));
    choose('Show art type', 'none');
    expect(screen.queryByLabelText('Mask')).not.toBeInTheDocument();
    choose('Show art type', '');
    expect(screen.getByLabelText('Mask')).not.toBeChecked();
  });

  it('asks before moving NSFW items into the main portfolio', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Select all 3' }));
    choose('New NSFW status', 'no');
    fireEvent.click(screen.getByRole('button', { name: 'Apply to 3 items' }));
    expect(screen.getByText(/1 item currently marked NSFW/)).toBeInTheDocument();
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as not NSFW' }));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(patch).toHaveBeenCalledWith('nude', { set: { nsfw: false } });
    expect(await screen.findByText('Updated 3 items')).toBeInTheDocument();
  });

  it('keeps the selection when saving fails', async () => {
    commit.mockRejectedValue(new Error('Insufficient permissions'));
    fireEvent.click(screen.getByLabelText('Ring'));
    choose('New NSFW status', 'yes');
    fireEvent.click(screen.getByRole('button', { name: 'Apply to 1 item' }));
    expect(await screen.findByText('Insufficient permissions')).toBeInTheDocument();
    expect(screen.getByLabelText('Ring')).toBeChecked();
  });
});
