import { Role } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bearer, signAccess, stubActiveUser } from './helpers';

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    institution: { findFirst: vi.fn(), update: vi.fn() },
    exhibition: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    auditLog: { create: vi.fn() },
  },
  redis: { scan: vi.fn(), del: vi.fn() },
}));

vi.mock('../src/config/db', () => ({ default: mocks.prisma }));
vi.mock('../src/config/redis', () => ({ redis: mocks.redis }));

import app from '../src/app';

const adminToken = bearer(signAccess(Role.ADMIN, 'admin_1'));

const exhibition = {
  id: 'ex_1',
  institutionId: 'inst_1',
  name: 'Spring Show',
  images: [],
  startDate: new Date('2026-07-01'),
  endDate: new Date('2026-07-10'),
  startTime: '10:00',
  endTime: '18:00',
  link: null,
  description: null,
  approvalStatus: 'APPROVED',
  submittedById: 'admin_1',
  approvedById: 'admin_1',
  approvedAt: new Date(),
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const validBody = {
  name: 'Spring Show',
  startDate: '2026-07-01',
  endDate: '2026-07-10',
  startTime: '10:00',
  endTime: '18:00',
};

beforeEach(() => {
  vi.clearAllMocks();
  stubActiveUser(mocks.prisma.user.findUnique, Role.ADMIN, { id: 'admin_1' });
  mocks.redis.scan.mockResolvedValue(['0', []]);
  mocks.redis.del.mockResolvedValue(0);
  mocks.prisma.auditLog.create.mockResolvedValue({});
});

describe('POST /api/v1/admin/institutions/:id/exhibitions', () => {
  it('404s when the institution is missing', async () => {
    mocks.prisma.institution.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/v1/admin/institutions/inst_1/exhibitions')
      .set(adminToken)
      .send(validBody);

    expect(res.status).toBe(404);
    expect(mocks.prisma.exhibition.create).not.toHaveBeenCalled();
  });

  it('201s, recomputes hasExhibition, and logs EXHIBITION_CREATE', async () => {
    mocks.prisma.institution.findFirst.mockResolvedValue({ id: 'inst_1' });
    mocks.prisma.exhibition.create.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.count.mockResolvedValue(1);
    mocks.prisma.institution.update.mockResolvedValue({});

    const res = await request(app)
      .post('/api/v1/admin/institutions/inst_1/exhibitions')
      .set(adminToken)
      .send(validBody);

    expect(res.status).toBe(201);
    // hasExhibition recomputed from the approved-exhibition count.
    expect(mocks.prisma.institution.update.mock.calls[0][0].data).toMatchObject({
      hasExhibition: true,
    });
    expect(mocks.prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'EXHIBITION_CREATE',
      targetModel: 'EXHIBITION',
      targetId: 'ex_1',
    });
  });
});

describe('exhibition address (admin)', () => {
  it('saves a trimmed address on create', async () => {
    mocks.prisma.institution.findFirst.mockResolvedValue({ id: 'inst_1' });
    mocks.prisma.exhibition.create.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.count.mockResolvedValue(1);
    mocks.prisma.institution.update.mockResolvedValue({});

    const res = await request(app)
      .post('/api/v1/admin/institutions/inst_1/exhibitions')
      .set(adminToken)
      .send({ ...validBody, address: '  12 Awolowo Road, Ikoyi ' });

    expect(res.status).toBe(201);
    expect(mocks.prisma.exhibition.create.mock.calls[0][0].data.address).toBe(
      '12 Awolowo Road, Ikoyi',
    );
  });

  it('updates the address on its own', async () => {
    mocks.prisma.exhibition.findFirst.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.update.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.count.mockResolvedValue(1);
    mocks.prisma.institution.update.mockResolvedValue({});

    const res = await request(app)
      .put('/api/v1/admin/institutions/inst_1/exhibitions/ex_1')
      .set(adminToken)
      .send({ address: '5 Marina, Lagos Island' });

    expect(res.status).toBe(200);
    expect(mocks.prisma.exhibition.update.mock.calls[0][0].data.address).toBe(
      '5 Marina, Lagos Island',
    );
  });

  it('clears the address with null and leaves the images alone', async () => {
    mocks.prisma.exhibition.findFirst.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.update.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.count.mockResolvedValue(1);
    mocks.prisma.institution.update.mockResolvedValue({});

    const res = await request(app)
      .put('/api/v1/admin/institutions/inst_1/exhibitions/ex_1')
      .set(adminToken)
      .send({ ...validBody, address: null });

    expect(res.status).toBe(200);
    const { data } = mocks.prisma.exhibition.update.mock.calls[0][0];
    expect(data.address).toBeNull();
    expect(data.images).toBeUndefined();
  });
});

describe('dates to be determined (admin)', () => {
  beforeEach(() => {
    mocks.prisma.institution.findFirst.mockResolvedValue({ id: 'inst_1' });
    mocks.prisma.exhibition.findFirst.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.create.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.update.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.count.mockResolvedValue(1);
    mocks.prisma.institution.update.mockResolvedValue({});
  });

  it.each([
    ['end', { endDate: null }],
    ['start', { startDate: null }],
    ['both', { startDate: null, endDate: null }],
  ])('creates with a TBD date: %s', async (_label, dates) => {
    const res = await request(app)
      .post('/api/v1/admin/institutions/inst_1/exhibitions')
      .set(adminToken)
      .send({ ...validBody, ...dates });

    expect(res.status).toBe(201);
    // Stored as null — never coerced to 1970.
    expect(mocks.prisma.exhibition.create.mock.calls[0][0].data).toMatchObject(dates);
  });

  it('still refuses a missing date', async () => {
    const { endDate: _endDate, ...body } = validBody;
    const res = await request(app)
      .post('/api/v1/admin/institutions/inst_1/exhibitions')
      .set(adminToken)
      .send(body);

    expect(res.status).toBe(400);
  });

  it('switches a dated exhibition to TBD', async () => {
    const res = await request(app)
      .put('/api/v1/admin/institutions/inst_1/exhibitions/ex_1')
      .set(adminToken)
      .send({ endDate: null });

    expect(res.status).toBe(200);
    expect(mocks.prisma.exhibition.update.mock.calls[0][0].data.endDate).toBeNull();
  });

  it('still refuses an end date before the stored start date', async () => {
    const res = await request(app)
      .put('/api/v1/admin/institutions/inst_1/exhibitions/ex_1')
      .set(adminToken)
      .send({ endDate: '2026-06-01' });

    expect(res.status).toBe(400);
    expect(mocks.prisma.exhibition.update).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/institutions/:id/exhibitions (public)', () => {
  it('404s for an unpublished/unapproved institution', async () => {
    mocks.prisma.institution.findFirst.mockResolvedValue(null);

    const res = await request(app).get('/api/v1/institutions/inst_1/exhibitions');

    expect(res.status).toBe(404);
  });

  it('200s and returns only active approved exhibitions', async () => {
    mocks.prisma.institution.findFirst.mockResolvedValue({ id: 'inst_1' });
    mocks.prisma.exhibition.findMany.mockResolvedValue([exhibition]);

    const res = await request(app).get('/api/v1/institutions/inst_1/exhibitions');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    const whereArg = mocks.prisma.exhibition.findMany.mock.calls[0][0].where;
    expect(whereArg).toMatchObject({
      approvalStatus: 'APPROVED',
      isActive: true,
    });
  });

  it('never returns the internal notes', async () => {
    mocks.prisma.institution.findFirst.mockResolvedValue({ id: 'inst_1' });
    mocks.prisma.exhibition.findMany.mockResolvedValue([
      { ...exhibition, notes: 'Submitted by: Ada <ada@example.com>' },
    ]);

    const res = await request(app).get('/api/v1/institutions/inst_1/exhibitions');

    expect(res.status).toBe(200);
    expect(res.body.data[0]).not.toHaveProperty('notes');
  });

  it('activates an exhibition via admin toggle', async () => {
    mocks.prisma.exhibition.findFirst.mockResolvedValue(exhibition);
    mocks.prisma.exhibition.update.mockResolvedValue({ ...exhibition, isActive: false });

    const res = await request(app)
      .post('/api/v1/admin/institutions/inst_1/exhibitions/ex_1/activate')
      .set(adminToken)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });
});
