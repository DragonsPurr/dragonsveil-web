import { toBatchItems, toPatch } from '@/sanity/lib/portfolio-batch';

describe('toBatchItems', () => {
  it('merges a draft with its published version, showing the draft values', () => {
    const items = toBatchItems([
      { _id: 'a', title: 'Old', medium: 'jewelry' },
      { _id: 'drafts.a', title: 'New', nsfw: true },
      { _id: 'drafts.b' },
    ]);
    expect(items).toEqual([
      { id: 'a', docIds: ['a', 'drafts.a'], title: 'New', image: null, medium: null, nsfw: true, published: true },
      { id: 'b', docIds: ['drafts.b'], title: 'Untitled', image: null, medium: null, nsfw: false, published: false },
    ]);
  });
});

describe('toPatch', () => {
  it('touches only the fields that were chosen', () => {
    expect(toPatch({ medium: 'jewelry' })).toEqual({ set: { medium: 'jewelry' } });
    expect(toPatch({ nsfw: false })).toEqual({ set: { nsfw: false } });
    expect(toPatch({ medium: null, nsfw: true })).toEqual({ set: { nsfw: true }, unset: ['medium'] });
  });
});
