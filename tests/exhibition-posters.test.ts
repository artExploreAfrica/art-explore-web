import { existsSync } from 'fs';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const upload = vi.hoisted(() => vi.fn());
vi.mock('../src/utils/s3Uploader', () => ({ uploadExhibitionImage: upload }));

import { attachExhibitionPosters, POSTERS } from '../src/dataMigrations/exhibitionPosters';
import { Tx } from '../src/dataMigrations/runner';

const ids = Object.keys(POSTERS);

const fakeTx = (find: (id: string) => unknown) => {
  const exhibition = {
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => find(where.id)),
    update: vi.fn(),
  };
  return { tx: { exhibition } as unknown as Tx, exhibition };
};

beforeEach(() => {
  upload.mockReset();
  upload.mockResolvedValue('https://s3/p.jpeg');
});

describe('attachExhibitionPosters', () => {
  it('has a file for every exhibition', () => {
    for (const file of Object.values(POSTERS)) {
      expect(existsSync(join(__dirname, '../src/dataMigrations/posters', file)), file).toBe(true);
    }
  });

  it('uploads a poster and attaches it', async () => {
    const { tx, exhibition } = fakeTx((id) => ({ id, name: 'X', institutionId: 'inst', images: [] }));

    const { changes } = await attachExhibitionPosters(tx);

    expect(changes).toHaveLength(ids.length);
    expect(upload.mock.calls[0].slice(0, 2)).toEqual(['inst', ids[0]]);
    expect(upload.mock.calls[0][2].buffer.length).toBeGreaterThan(10_000);
    expect(exhibition.update).toHaveBeenCalledWith({
      where: { id: ids[0] },
      data: { images: ['https://s3/p.jpeg'] },
    });
  });

  it('leaves alone an exhibition that has an image, and skips a missing one', async () => {
    const { tx, exhibition } = fakeTx((id) =>
      id === ids[0] ? { id, name: 'X', institutionId: 'inst', images: ['https://s3/mine.jpeg'] } : null,
    );

    const { changes, warnings } = await attachExhibitionPosters(tx);

    expect(changes).toEqual([]);
    expect(warnings).toHaveLength(ids.length);
    expect(upload).not.toHaveBeenCalled();
    expect(exhibition.update).not.toHaveBeenCalled();
  });
});
