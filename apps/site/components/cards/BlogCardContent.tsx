import { RiArrowRightLine } from '@remixicon/react';
import { getLocalDateString } from '@/site/src/utils/getLocalDateString';
import { Badge, Button } from '@tet/ui';
import classNames from 'classnames';
import Image from 'next/image';
import { StrapiImage } from '../strapiImage/strapi-image';
import { BlogCardProps } from './BlogCard';

const BlogCardContent = ({
  title,
  date,
  description,
  image,
  badge,
  categories,
  background = 'medium',
  fullHeight,
  href,
}: Omit<BlogCardProps, 'externalPage'>) => {
  const imgClassName =
    'w-full aspect-video object-cover object-center group-hover:scale-105 duration-700';

  return (
    <div
      className={classNames(
        'group rounded-lg border border-primary-2 duration-700 flex flex-col',
        {
          'cursor-pointer': !!href,
          'bg-primary-2 hover:bg-primary-3': background === 'medium',
          'bg-primary-0 hover:bg-primary-1': background === 'light',
          'h-full': fullHeight,
        }
      )}
    >
      {/* Image de la carte */}
      <div className="rounded-t-lg overflow-hidden relative shrink-0">
        {image ? (
          <StrapiImage
            media={image}
            // Grille de 3 colonnes au plus (CardsWrapper, MasonryGallery),
            // majorée du zoom au survol.
            sizes="(min-width: 1440px) 460px, (min-width: 1024px) 35vw, (min-width: 768px) 50vw, 100vw"
            className={classNames('group-hover:brightness-90', imgClassName)}
          />
        ) : (
          <Image
            className={classNames(
              'bg-primary-0 group-hover:bg-primary-1',
              imgClassName
            )}
            src="/placeholder.svg"
            alt="pas d'image disponible"
            width={354}
            height={201}
          />
        )}

        {!!badge && (
          <div className="absolute top-0 left-0 p-4">
            <Badge title={badge} variant="standard" size="sm" />
          </div>
        )}
      </div>

      {/* Date, catégories, titre et description */}
      <div className="p-6 h-full flex flex-col gap-4 justify-between">
        <div className="flex flex-col gap-2">
          {!!date && (
            <p className="mb-0 text-grey-6 text-sm">
              {getLocalDateString(date)}
            </p>
          )}
          {!!categories && categories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {categories.map((category, idx) => (
                <Badge
                  key={`${idx}-${category}`}
                  title={category}
                  variant="info"
                  type="outlined"
                  size="sm"
                />
              ))}
            </div>
          )}
          <h3 className="mb-0 text-xl leading-8">{title}</h3>
          {!!description && <p className="mb-0 paragraphe-16">{description}</p>}
        </div>

        {!!href && (
          <Button
            aria-label={`Lien vers la page ${title}`}
            icon={<RiArrowRightLine />}
            size="sm"
            variant="outlined"
            className="ml-auto"
          />
        )}
      </div>
    </div>
  );
};

export default BlogCardContent;
