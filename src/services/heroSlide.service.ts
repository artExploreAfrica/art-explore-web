import { AuditAction, HeroSlide, TargetModel } from '@prisma/client';
import prisma from '../config/db';
import { NotFoundError } from '../utils/AppError';
import { auditLog } from '../utils/auditLogger';
import { deleteS3ObjectByUrl } from '../utils/s3Uploader';

/** The slides whose photo an admin has replaced. Public. */
export const list = async (): Promise<Pick<HeroSlide, 'id' | 'imageUrl'>[]> =>
  prisma.heroSlide.findMany({ select: { id: true, imageUrl: true } });

/** Use an uploaded photo for a slide, replacing (and deleting) any earlier upload. */
export const setImage = async (
  actorId: string,
  id: string,
  imageUrl: string,
): Promise<HeroSlide> => {
  const previous = await prisma.heroSlide.findUnique({ where: { id } });

  const slide = await prisma.heroSlide.upsert({
    where: { id },
    create: { id, imageUrl },
    update: { imageUrl },
  });

  if (previous) await deleteS3ObjectByUrl(previous.imageUrl);

  await auditLog(actorId, AuditAction.IMAGE_UPLOAD, TargetModel.HERO_SLIDE, id, { imageUrl });
  return slide;
};

/** Go back to the slide's default photo. */
export const removeImage = async (actorId: string, id: string): Promise<HeroSlide> => {
  const current = await prisma.heroSlide.findUnique({ where: { id } });
  if (!current) throw NotFoundError('Hero slide image');

  const slide = await prisma.heroSlide.delete({ where: { id } });
  await deleteS3ObjectByUrl(slide.imageUrl);

  await auditLog(actorId, AuditAction.DELETE, TargetModel.HERO_SLIDE, id, {
    removedImageUrl: slide.imageUrl,
  });
  return slide;
};
