import { formatMoney } from '@/app/lib/shop-pricing';
import { retrieveShopProduct } from '@/app/lib/shop';
import { ProductPurchase } from '@/components/shop/ProductPurchase';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

type ProductPageProps = {
  params: Promise<{ handle: string }>;
};

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { handle } = await params;
  const result = await retrieveShopProduct(handle);
  if (!result.ok) return { title: 'Product' };
  const { product } = result;
  const description = product.description ?? undefined;
  const image = product.images[0];
  return {
    title: product.name,
    description,
    alternates: { canonical: `/shop/${product.handle}` },
    openGraph: {
      type: 'website',
      title: product.name,
      description,
      url: `/shop/${product.handle}`,
      ...(image ? { images: [{ url: image, alt: product.name }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: product.name,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { handle } = await params;
  const result = await retrieveShopProduct(handle);

  if (!result.ok) {
    if (result.code === 'not_found') notFound();
    return (
      <div className="container mx-auto">
        <div
          className="rounded-lg border border-red-700 bg-red-900/40 px-4 py-3 font-cormorant_garamond text-lg text-red-100"
          role="alert"
        >
          {result.error}
        </div>
        <p className="mt-6">
          <Link href="/shop" className="dp-link font-cinzel text-lg">
            ← Back to shop
          </Link>
        </p>
      </div>
    );
  }

  const { product } = result;
  const price = formatMoney(product.unitAmount, product.currency);
  const [mainImage, ...moreImages] = product.images;

  return (
    <div className="container mx-auto w-full">
      <p className="mb-6">
        <Link href="/shop" className="dp-link font-cinzel text-lg">
          ← Back to shop
        </Link>
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-start">
        <div className="space-y-4 max-w-lg w-full">
          <div className="rounded-lg overflow-hidden bg-gray-800/60 aspect-square">
            {mainImage ? (
              <Image
                src={mainImage}
                alt={product.name}
                className="w-full h-full object-cover"
                width={800}
                height={800}
                sizes="(max-width: 560px) 100vw, 512px"
                priority
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center font-cormorant_garamond text-gray-400 text-xl">
                No image
              </div>
            )}
          </div>
          {moreImages.length > 0 ? (
            <ul className="grid grid-cols-4 gap-2">
              {moreImages.map((src) => (
                <li key={src} className="rounded-sm overflow-hidden bg-gray-800/60 aspect-square">
                  <Image src={src} alt="" width={200} height={200} sizes="128px" className="w-full h-full object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="space-y-4">
          <h1 className="dp-page-header mb-0">{product.name}</h1>
          {price ? (
            <p className="font-cinzel_decorative text-3xl text-red-600">{price}</p>
          ) : null}
          {product.description ? (
            <div className="dp-body-text whitespace-pre-wrap">{product.description}</div>
          ) : null}

          <ProductPurchase product={product} />
        </div>
      </div>
    </div>
  );
}
