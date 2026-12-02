import { readFileSync } from 'fs';
import { join } from 'path';
import { uploadExhibitionImage } from '../utils/s3Uploader';
import { DataMigrationResult, Tx } from './runner';

/** Live exhibition id → its poster in ./posters. */
export const POSTERS: Record<string, string> = {
  cmx6272ls0019qj93s7w989rs: 'adegbola.jpeg', // Adegbola Gallery — Imperfect Beings
  cmx61mv7a000jqj93ylyh48x9: 'alexies.jpeg', // Alexis Gallery — Gèlè
  cmx5xxrhm0003qjt9zpwnfc13: 'artXlagos.jpeg', // ART X Lagos
  cmx631djf001uqj93rxglplk3: 'dada-gallery.jpeg', // Dada Gallery — In Daylight or in Dream
  cmx6297l0001jqj938l0kc7iw: 'didi-museum.jpeg', // DIDI Museum — An Ecology of Possibilities
  cmx61ruq3000rqj93q43ziruz: 'kuta.jpeg', // Kuta Arts Foundation — After the Encounter
  cmx61pdpk000nqj932lnig8dx: 'nchedo-art.jpeg', // Nchedo art foundation — Open Studio
  cmx61b1gc000dqj93gtv293mm: 'nomadic.jpeg', // Nomadic Art Gallery — Every House Remembers
  cmx618ave0009qj93ffifcrxq: 'Rele-gallery.jpeg', // Rele Gallery — Good Evening Good Evening Street
  cmx621c5g000zqj936s70murq: 'soto-gallery.jpeg', // Soto Gallery — Before We Know Ourselves
  cmx61yk1i000vqj9391skfmy4: 'Tiwani.jpeg', // Tiwani Contemporary — Becoming Immortal
};

/**
 * Upload the December 2026 posters to S3 and attach them. An exhibition that
 * already has an image is left alone, and one this database doesn't have is
 * skipped, so nothing is uploaded outside production.
 */
export const attachExhibitionPosters = async (tx: Tx): Promise<DataMigrationResult> => {
  const changes: string[] = [];
  const warnings: string[] = [];

  for (const [id, file] of Object.entries(POSTERS)) {
    const exhibition = await tx.exhibition.findUnique({ where: { id } });
    if (!exhibition) {
      warnings.push(`exhibition not found, skipped — ${id} (${file})`);
      continue;
    }
    if (exhibition.images.length > 0) {
      warnings.push(`already has an image, left alone — ${exhibition.name}`);
      continue;
    }

    const url = await uploadExhibitionImage(exhibition.institutionId, id, {
      buffer: readFileSync(join(__dirname, 'posters', file)),
      mimetype: 'image/jpeg',
      originalname: file,
    });
    await tx.exhibition.update({ where: { id }, data: { images: [url] } });
    changes.push(`${exhibition.name}: ${url}`);
  }

  return { changes, warnings };
};
