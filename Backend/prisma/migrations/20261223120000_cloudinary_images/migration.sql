ALTER TABLE "User"
  ADD COLUMN "profilePhotoUrl" TEXT,
  ADD COLUMN "profilePhotoPublicId" TEXT;

ALTER TABLE "Category"
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "imagePublicId" TEXT;

ALTER TABLE "Brand"
  ADD COLUMN "imagePublicId" TEXT;

ALTER TABLE "HomeCategoryCard"
  ADD COLUMN "imagePublicId" TEXT;

ALTER TABLE "Product"
  ADD COLUMN "imagePublicIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "ProductOffer"
  ADD COLUMN "imagePublicId" TEXT;

ALTER TABLE "CustomerOrder"
  ADD COLUMN "images" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "imagePublicIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
