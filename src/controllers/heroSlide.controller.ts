import { Request, Response } from 'express';
import * as heroSlideService from '../services/heroSlide.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { successResponse } from '../utils/response';
import { uploadHeroImage } from '../utils/s3Uploader';

/** GET /api/v1/hero-slides — public. */
export const list = asyncHandler(async (_req: Request, res: Response) => {
  const slides = await heroSlideService.list();
  return successResponse(res, slides, 'Hero slides retrieved');
});

export const uploadImageHandler = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('No image file provided (field name must be "image")', 400);
  }
  const url = await uploadHeroImage(req.params.id, req.file);
  const slide = await heroSlideService.setImage(req.user!.id, req.params.id, url);
  return successResponse(res, slide, 'Image uploaded', 201);
});

export const removeImageHandler = asyncHandler(async (req: Request, res: Response) => {
  const slide = await heroSlideService.removeImage(req.user!.id, req.params.id);
  return successResponse(res, slide, 'Image removed');
});
