import { Role } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bearer, signAccess, stubActiveUser } from './helpers';

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    heroSlide: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
    auditLog: { create: vi.fn() },
  },
  redis: {},
  s3: { uploadHeroImage: vi.fn(), deleteS3ObjectByUrl: vi.fn() },
}));

vi.mock('../src/config/db', () => ({ default: mocks.prisma }));
vi.mock('../src/config/redis', () => ({ redis: mocks.redis }));
vi.mock('../src/utils/s3Uploader', async (original) => ({
  ...(await original<typeof import('../src/utils/s3Uploader')>()),
  ...mocks.s3,
}));

import app from '../src/app';

const adminToken = bearer(signAccess(Role.ADMIN, 'admin_1'));
const path = '/api/v1/admin/hero-slides/wunika/image';
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

beforeEach(() => {
  vi.clearAllMocks();
  stubActiveUser(mocks.prisma.user.findUnique, Role.ADMIN, { id: 'admin_1' });
  mocks.prisma.heroSlide.findUnique.mockResolvedValue(null);
  mocks.prisma.heroSlide.upsert.mockImplementation(async ({ create }) => create);
  mocks.prisma.heroSlide.delete.mockResolvedValue({ id: 'wunika', imageUrl: 'https://s3/old.jpg' });
  mocks.s3.uploadHeroImage.mockResolvedValue('https://s3/new.png');
});

describe('GET /api/v1/hero-slides', () => {
  it('is public', async () => {
    const rows = [{ id: 'wunika', imageUrl: 'https://s3/a.jpg' }];
    mocks.prisma.heroSlide.findMany.mockResolvedValue(rows);

    const res = await request(app).get('/api/v1/hero-slides');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(rows);
  });
});

describe('POST /api/v1/admin/hero-slides/:id/image', () => {
  it('stores the uploaded photo and logs it', async () => {
    const res = await request(app).post(path).set(adminToken).attach('image', png, 'a.png');

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ id: 'wunika', imageUrl: 'https://s3/new.png' });
    expect(mocks.s3.deleteS3ObjectByUrl).not.toHaveBeenCalled();
    expect(mocks.prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'IMAGE_UPLOAD',
      targetModel: 'HERO_SLIDE',
      targetId: 'wunika',
    });
  });

  it('deletes the photo it replaces', async () => {
    mocks.prisma.heroSlide.findUnique.mockResolvedValue({ id: 'wunika', imageUrl: 'https://s3/old.jpg' });

    await request(app).post(path).set(adminToken).attach('image', png, 'a.png');

    expect(mocks.s3.deleteS3ObjectByUrl).toHaveBeenCalledWith('https://s3/old.jpg');
  });

  it('refuses an unknown slide, a missing file, and anyone but an admin', async () => {
    const unknown = await request(app)
      .post('/api/v1/admin/hero-slides/nope/image')
      .set(adminToken)
      .attach('image', png, 'a.png');
    expect(unknown.status).toBe(400);

    expect((await request(app).post(path).set(adminToken)).status).toBe(400);
    expect((await request(app).post(path)).status).toBe(401);

    stubActiveUser(mocks.prisma.user.findUnique, Role.USER, { id: 'user_1' });
    const user = await request(app).post(path).set(bearer(signAccess(Role.USER, 'user_1')));
    expect(user.status).toBe(403);
    expect(mocks.s3.uploadHeroImage).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/v1/admin/hero-slides/:id/image', () => {
  it('goes back to the default photo and deletes the upload', async () => {
    mocks.prisma.heroSlide.findUnique.mockResolvedValue({ id: 'wunika', imageUrl: 'https://s3/old.jpg' });

    const res = await request(app).delete(path).set(adminToken);

    expect(res.status).toBe(200);
    expect(mocks.prisma.heroSlide.delete).toHaveBeenCalledWith({ where: { id: 'wunika' } });
    expect(mocks.s3.deleteS3ObjectByUrl).toHaveBeenCalledWith('https://s3/old.jpg');
  });

  it('404s when the slide already uses its default', async () => {
    expect((await request(app).delete(path).set(adminToken)).status).toBe(404);
  });
});
