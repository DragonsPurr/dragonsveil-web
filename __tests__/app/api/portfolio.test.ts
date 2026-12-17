/** @jest-environment node */
const fetchMock = jest.fn();
jest.mock('@/app/lib/sanity', () => ({
  isSanityConfigured: () => true,
  sanityClient: { fetch: (...args: unknown[]) => fetchMock(...args) },
  urlFor: () => null,
}));

import { NextRequest } from 'next/server';
import { GET } from '@/app/api/portfolio/route';

function request(query: string, cookie?: string) {
  return new NextRequest(`http://localhost/api/portfolio?${query}`, {
    headers: cookie ? { cookie } : {},
  });
}

describe('GET /api/portfolio', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation((query: string) => Promise.resolve(query.includes('count(') ? 0 : []));
  });

  it('serves only SFW items by default', async () => {
    const res = await GET(request('page=1'));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('coalesce(nsfw, false) == $nsfw'), { nsfw: false, medium: null });
  });

  it('refuses NSFW items without the age confirmation cookie', async () => {
    const res = await GET(request('page=1&nsfw=1'));
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves NSFW items once the visitor confirmed their age', async () => {
    const res = await GET(request('page=1&nsfw=1', 'dv-age-ok=1'));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), { nsfw: true, medium: null });
  });

  it('filters both the count and the page by art type', async () => {
    const res = await GET(request('page=1&medium=masquerade-masks'));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [query, params] of fetchMock.mock.calls) {
      expect(query).toContain('medium == $medium');
      expect(params).toMatchObject({ nsfw: false, medium: 'masquerade-masks' });
    }
  });

  it('rejects an unknown art type', async () => {
    const res = await GET(request('page=1&medium=nope'));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
