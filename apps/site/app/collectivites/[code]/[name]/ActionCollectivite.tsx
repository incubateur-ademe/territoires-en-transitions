'use client';

import Markdown from '@/site/components/markdown/Markdown';
import { StrapiImage } from '@/site/components/strapiImage/strapi-image';
import { Button } from '@tet/ui';
import classNames from 'classnames';
import { useEffect, useRef, useState } from 'react';
import type { TexteCollectivite } from '../../utils';

const splitContent = (content: string, limit: number) => {
  let newContent = content.slice(0, limit);
  const sentenceEnd = content.slice(limit).split(' ')[0];
  newContent += sentenceEnd;
  return newContent;
};

type ActionCollectiviteProps = {
  action: TexteCollectivite;
  inline?: boolean;
};

const ActionCollectivite = ({
  action: { titre, contenu: contenuInitial, image },
  inline = false,
}: ActionCollectiviteProps) => {
  const [contenuOpen, setContenuOpen] = useState(false);
  const [depasse, setDepasse] = useState(false);
  const texteRef = useRef<HTMLDivElement>(null);
  const limitContent = 700;

  useEffect(() => {
    const element = texteRef.current;
    if (!inline || contenuOpen || !element) return;
    const observer = new ResizeObserver(() =>
      setDepasse(element.scrollHeight > element.clientHeight + 1)
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inline, contenuOpen]);

  // enlève les sauts de ligne en trop et les lignes vides
  const contenu = contenuInitial
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');

  // crée une version tronquée du contenu (affichée avec le bouton "Lire plus")
  const pourraitEtreTronque = !inline && contenu.length > limitContent;
  const contenuTronque = pourraitEtreTronque
    ? splitContent(contenu, limitContent)
    : contenu;

  // détermine si le contenu est effectivement tronqué
  // (les boutons Lire moins/Lire plus doivent être affichés)
  const estTronque = contenu !== contenuTronque;
  const afficheBouton = inline ? depasse || contenuOpen : estTronque;

  return (
    <div
      className={classNames('rounded-[10px] bg-white overflow-hidden', {
        'flex flex-col md:flex-row': inline,
      })}
    >
      {image && inline && (
        <figure className="relative m-0 h-[220px] md:h-auto md:min-h-[220px] w-full md:w-[38%] shrink-0 overflow-hidden">
          <StrapiImage
            media={image}
            sizes="(min-width: 768px) 320px, 100vw"
            className="object-cover object-center h-full w-full"
            containerClassName="h-full w-full"
          />
          {!!image.caption && (
            <figcaption className="absolute inset-x-0 bottom-0 px-4 pt-8 pb-3 text-xs leading-4 text-white bg-gradient-to-t from-primary-10/80 to-transparent">
              {image.caption}
            </figcaption>
          )}
        </figure>
      )}
      {image && !inline && (
        <StrapiImage
          media={image}
          // Colonne de 8/11 du contenu dès lg, recadrée en 450 px de haut : en
          // dessous de 800 px de large, une photo 16/9 déborde de la colonne.
          sizes="(min-width: 1440px) 1000px, (min-width: 1100px) 73vw, 800px"
          className="object-cover object-center h-full w-full"
          containerClassName="h-[450px] w-full overflow-hidden"
          caption
        />
      )}

      <div
        className={classNames({
          'py-10 px-8 lg:p-8': !inline,
          'p-6 md:px-8': inline,
          '-mb-6': !estTronque && !inline,
        })}
      >
        <h2
          className={classNames({
            'text-[1.75rem]': !inline,
            'text-lg leading-7 mb-3 line-clamp-1': inline,
          })}
        >
          {titre}
        </h2>
        <div
          ref={texteRef}
          className={classNames({
            'mb-2': inline,
            'line-clamp-2': inline && !contenuOpen,
          })}
        >
          <Markdown
            texte={estTronque && !contenuOpen ? `${contenuTronque}...` : contenu}
            className={classNames({
              'paragraphe-16 mb-6': !inline,
              'text-sm leading-6 text-grey-9 [&_p]:mb-2': inline,
            })}
          />
        </div>

        {afficheBouton && (
          <Button
            onClick={() => setContenuOpen((prevState) => !prevState)}
            variant="underlined"
            size={inline ? 'sm' : undefined}
          >
            {contenuOpen ? 'Lire moins' : 'Lire plus'}
          </Button>
        )}
      </div>
    </div>
  );
};

export default ActionCollectivite;
