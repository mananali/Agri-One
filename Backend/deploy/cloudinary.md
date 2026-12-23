# Cloudinary image storage

The NestJS API uploads images with Cloudinary's official Node SDK. Upload requests use Multer memory storage, require the existing bearer token, and never return or send the Cloudinary API secret.

## Backend environment

Set these variables on the backend only:

```env
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

On Render, open the existing API service's **Environment** page and add all three names there. Mark `CLOUDINARY_API_SECRET` as secret. Do not add these names to `Frontend/.env.local`, mobile app configuration, or any `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` variable. The API returns only Cloudinary `secure_url` and `public_id` values.

The Docker Compose production service receives these variables from `Backend/deploy/production/production.env`. The Docker image contains only the SDK and backend code; it does not bake credentials into an image layer.

## Upload APIs

All endpoints use `Authorization: Bearer <access-token>` and accept `multipart/form-data`. Images must be JPG, PNG, WebP, or AVIF, have a matching file signature, and be at most 5 MB each.

| Endpoint | File field | Folder / behavior |
| --- | --- | --- |
| `POST /api/v1/admin/products/image` | `image` | One product image; returns `imageUrl` and `publicId` |
| `POST /api/v1/admin/products/images` | `images` | Up to 8 product images; returns URLs and IDs |
| `POST /api/v1/admin/media/images` | `file` and `folder` | One image; `folder` is `products`, `categories`, `farmers`, `banners`, or `orders` |
| `POST /api/v1/admin/media/images/batch` | `files` and `folder` | Up to 8 images in one allowed folder |
| `POST /api/v1/admin/categories/:id/image` | `image` | Saves category URL and ID in PostgreSQL |
| `POST /api/v1/admin/home-category-cards/:slug/image` | `image` | Saves homepage category-card URL and ID |
| `POST /api/v1/admin/homepage/hero-banners/:id/image` | `image` | Saves banner URL and ID in the existing platform-setting JSON |
| `POST /api/v1/admin/promotions/home-posters` | `images` | Up to 10 posters in the banner folder; URLs and IDs are saved together |
| `POST /api/v1/admin/orders/:id/images` | `images` | Up to 8 order images; saves URLs and IDs on the order |
| `POST /api/v1/auth/me/profile-photo` | `file` | Saves the signed-in user's profile URL and ID |

Generic upload requests include a multipart `folder` field with one of the five listed folder names. The API stores assets under `agri-one/<folder>` and returns `secureUrl` / `imageUrl` plus `publicId`. Generic deletion uses `DELETE /api/v1/admin/media/images` with JSON `{ "publicId": "agri-one/products/..." }`. It rejects IDs outside the Agri-One namespace and IDs still referenced by saved image records.

Existing local profile photos and existing non-Cloudinary image URLs remain readable. Private compliance documents continue to use their existing private storage flow.

## Database deployment

The migration `20261223120000_cloudinary_images` adds Cloudinary IDs and image fields to the existing User, Category, Brand, HomeCategoryCard, Product, ProductOffer, and CustomerOrder models. It uses nullable columns or empty-array defaults, so existing rows remain valid. Apply it with `npm run db:deploy` during a Render deploy; the production Docker entrypoint already runs `prisma migrate deploy` at startup.
