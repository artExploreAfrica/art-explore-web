-- NULL start or end date = "to be determined". Existing dates are unchanged.
-- AlterTable
ALTER TABLE "Exhibition" ALTER COLUMN "startDate" DROP NOT NULL,
ALTER COLUMN "endDate" DROP NOT NULL;
