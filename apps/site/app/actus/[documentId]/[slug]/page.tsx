import { RiArrowLeftLine, RiArrowRightLine } from '@remixicon/react';
import { ParagrapheCustomArticleData } from '@/site/app/types';
import ButtonsList, {
  ButtonsListType,
} from '@/site/components/buttons/ButtonsList';
import Section from '@/site/components/sections/Section';
import { StrapiImage } from '@/site/components/strapiImage/strapi-image';
import EmbededVideo from '@/site/components/video/EmbededVideo';
import { getLocalDateString } from '@/site/src/utils/getLocalDateString';
import { getUpdatedMetadata } from '@/site/src/utils/getUpdatedMetadata';
import { Badge, Button } from '@tet/ui';
import { Metadata, ResolvingMetadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { GallerieArticleData, ImageArticleData } from '../../../types';
import GallerieArticle from './GallerieArticle';
import InfoArticle from './InfoArticle';
import ParagrapheArticle, { ARTICLE_IMAGE_SIZES } from './ParagrapheArticle';
import { getData, getMetaData, resolveActualiteDocumentId } from './utils';

type ArticleParams = Promise<{ documentId: string; slug: string }>;

export async function generateMetadata(
  { params }: { params: ArticleParams },
  parent: ResolvingMetadata
): Promise<Metadata> {
  const resolved = await resolveActualiteDocumentId((await params).documentId);
  const data = resolved ? await getMetaData(resolved.documentId) : null;
  if (!data) return { title: 'Actualités' };

  const metadata = (await parent) as Metadata;

  const newMetaData = getUpdatedMetadata(metadata, {
    title: data.title ?? 'Actualités',
    networkTitle: data.title,
    description: data.description,
    image: data.image,
  });

  return {
    ...newMetaData,
    openGraph: {
      ...newMetaData.openGraph,
      type: 'article',
      publishedTime: data.publishedAt,
      modifiedTime: data.updatedAt,
    },
  };
}

const ImageArticle = ({
  image: { data, legendeVisible },
}: {
  image: ImageArticleData;
}) =>
  data ? (
    <StrapiImage
      media={data}
      sizes={ARTICLE_IMAGE_SIZES}
      className="max-h-[400px]"
      containerClassName="max-w-full lg:max-w-[80%] h-full flex flex-col justify-center items-center mx-auto mb-6"
      caption={legendeVisible}
    />
  ) : null;

const Article = async ({ params }: { params: ArticleParams }) => {
  const { documentId: param, slug } = await params;
  const resolved = await resolveActualiteDocumentId(param);
  if (!resolved) return notFound();
  if (resolved.isLegacyId) {
    permanentRedirect(`/actus/${resolved.documentId}/${slug}`);
  }

  const data = await getData(resolved.documentId);
  if (!data) return notFound();

  return (
    <>
      {/* Image de couverture */}
      <div className="bg-primary-0 h-fit w-full">
        <StrapiImage
          media={data.couverture}
          // Recadrée en 480 px de haut : sous 854 px de large, une photo 16/9
          // déborde de la largeur de l'écran.
          sizes="(min-width: 1600px) 1600px, (min-width: 854px) 100vw, 854px"
          className="h-full w-full object-cover object-center"
          containerClassName="h-[480px] w-full overflow-hidden 2xl:max-w-[1600px] mx-auto"
          caption
          priority
        />
      </div>

      <Section containerClassName="!py-8 mb-6">
        {/* Catégories */}
        {!!data.categories && data.categories.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {data.categories.map((category, idx) => (
              <Badge
                key={`${idx}-${category}`}
                title={category}
                variant="info"
                size="sm"
              />
            ))}
          </div>
        )}

        {/* Titre */}
        <h1 className="mb-0">{data.titre}</h1>

        {/* Date de création et date d'édition */}
        <p className="text-sm text-grey-6 mb-0">
          Le {getLocalDateString(data.dateCreation)}
          {data.dateEdition &&
          getLocalDateString(data.dateCreation) !==
            getLocalDateString(data.dateEdition) ? (
            <span>
              {' '}
              &bull; Mis à jour le {getLocalDateString(data.dateEdition)}
            </span>
          ) : (
            ''
          )}
        </p>
      </Section>

      {/* Contenu de l'article */}
      <div className="flex flex-col gap-12">
        {data.contenu.map((section, index) => (
          <Section key={index} containerClassName="!py-0" className="article">
            {
              // Contenu de type parapraphe (titre, texte, image)
              section.type === 'paragraphe' ? (
                <ParagrapheArticle
                  paragraphe={section.data as ParagrapheCustomArticleData}
                />
              ) : // Contenu de type image
              section.type === 'image' ? (
                <ImageArticle image={section.data as ImageArticleData} />
              ) : // Contenu de type gallerie d'images
              section.type === 'gallerie' ? (
                <GallerieArticle data={section.data as GallerieArticleData} />
              ) : // Contenu de type vidéo Youtube ou Dailymotion
              section.type === 'video' ? (
                <EmbededVideo
                  url={section.data as string}
                  className="lg:w-4/5"
                />
              ) : // Contenu de type liste de boutons
              section.type === 'boutons' ? (
                <ButtonsList
                  boutons={section.data as ButtonsListType}
                  className="mx-auto"
                />
              ) : // Contenu de type info (dans un cadre bleu)
              section.type === 'info' ? (
                <InfoArticle texte={section.data as string} />
              ) : (
                <></>
              )
            }
          </Section>
        ))}
      </div>

      <Section className="!flex-row flex-wrap justify-between gap-y-14">
        {!!data.prevDocumentId && (
          <Button
            href={`/actus/${data.prevDocumentId}`}
            variant="underlined"
            icon={<RiArrowLeftLine />}
            className="order-1"
          >
            Précédent
          </Button>
        )}
        <Button
          href="/actus"
          variant="underlined"
          className="mx-auto max-sm:order-last order-2"
        >
          Retour à la liste des articles
        </Button>
        {!!data.nextDocumentId && (
          <Button
            href={`/actus/${data.nextDocumentId}`}
            variant="underlined"
            icon={<RiArrowRightLine />}
            iconPosition="right"
            className="order-3"
          >
            Suivant
          </Button>
        )}
      </Section>
    </>
  );
};

export default Article;
