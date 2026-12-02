import { Router } from 'express';
import * as heroSlideController from '../controllers/heroSlide.controller';

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Hero slides
 *   description: Photos on the home page's hero
 */

/**
 * @swagger
 * /api/v1/hero-slides:
 *   get:
 *     summary: Hero slides whose photo an admin has replaced
 *     description: A slide that is not listed uses its default photo.
 *     tags: [Hero slides]
 *     responses:
 *       200: { description: A list of id and imageUrl }
 */
router.get('/', heroSlideController.list);

export default router;
