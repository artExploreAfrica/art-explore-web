import { z } from 'zod';

/** The home page's hero slides, in order. Matches frontend/src/data/heroSlides.js. */
export const HERO_SLIDE_IDS = ['discover', 'wunika', 'biennial', 'tags'] as const;

export const heroSlideParamsSchema = z.object({
  id: z.enum(HERO_SLIDE_IDS),
});
