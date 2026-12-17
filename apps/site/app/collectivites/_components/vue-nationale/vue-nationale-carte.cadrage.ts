'use client';

import { useEffect, useRef, useState } from 'react';
import type { CadrePlan, PointPlan } from './vue-nationale-carte.projection';

export type MargesCadrage = {
  haut: number;
  droite: number;
  bas: number;
  gauche: number;
};

export type OptionsCadrage = { marges: MargesCadrage; zoomMax?: number };

type PointEcran = { x: number; y: number };

type Taille = { largeur: number; hauteur: number };

type Vue = { cx: number; cy: number; echelle: number };

type Rappels = {
  surPret: (pret: boolean) => void;
  surFin: (cadre: CadrePlan) => void;
  surClic: (cible: Element) => void;
};

const ZOOM_MAX = 64;
const DELAI_FIN_GESTE = 150;
const SEUIL_GLISSE = 3;
const PAS_CLAVIER = 80;
const DUREE_ZOOM = 250;

const FLECHES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const borner = (valeur: number, min: number, max: number) =>
  Math.min(max, Math.max(min, valeur));

const calculerEchelle = (
  cadre: CadrePlan,
  marges: MargesCadrage,
  taille: Taille
) =>
  Math.min(
    Math.max(1, taille.largeur - marges.gauche - marges.droite) / cadre.largeur,
    Math.max(1, taille.hauteur - marges.haut - marges.bas) / cadre.hauteur
  );

export const createCadrageCarte = () => {
  let conteneur: HTMLElement | null = null;
  let svg: SVGSVGElement | null = null;
  let rappels: Rappels | null = null;
  let taille: Taille = { largeur: 0, hauteur: 0 };
  let vue: Vue | null = null;
  let ensemble: { cadre: CadrePlan; marges: MargesCadrage } | null = null;
  let limites: CadrePlan | null = null;
  let echelleMin = 0;
  let animation: number | null = null;
  let finGeste: ReturnType<typeof setTimeout> | undefined;
  const pointeurs = new Map<number, PointEcran>();
  let glisse: {
    depart: PointEcran;
    vue: Vue;
    actif: boolean;
    cible: EventTarget | null;
  } | null = null;
  let pincement: {
    distance: number;
    echelle: number;
    point: PointPlan;
  } | null = null;
  let plusieursDoigts = false;
  const ecouteurs = new Set<() => void>();

  const estPret = () =>
    taille.largeur > 0 && taille.hauteur > 0 && echelleMin > 0;

  const cadreVisible = (v: Vue): CadrePlan => ({
    x: v.cx - taille.largeur / 2 / v.echelle,
    y: v.cy - taille.hauteur / 2 / v.echelle,
    largeur: taille.largeur / v.echelle,
    hauteur: taille.hauteur / v.echelle,
  });

  const bornerVue = (v: Vue): Vue => ({
    echelle: borner(v.echelle, echelleMin, echelleMin * ZOOM_MAX),
    cx: limites ? borner(v.cx, limites.x, limites.x + limites.largeur) : v.cx,
    cy: limites ? borner(v.cy, limites.y, limites.y + limites.hauteur) : v.cy,
  });

  const appliquer = (v: Vue) => {
    if (!svg || !estPret()) return;
    vue = bornerVue(v);
    const { x, y, largeur, hauteur } = cadreVisible(vue);
    svg.setAttribute('viewBox', `${x} ${y} ${largeur} ${hauteur}`);
    ecouteurs.forEach((ecouteur) => ecouteur());
  };

  const signalerFin = () => {
    clearTimeout(finGeste);
    if (vue) rappels?.surFin(cadreVisible(vue));
  };

  const programmerFin = () => {
    clearTimeout(finGeste);
    finGeste = setTimeout(() => {
      if (pointeurs.size === 0) signalerFin();
    }, DELAI_FIN_GESTE);
  };

  const arreterAnimation = () => {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
  };

  const animerVers = (cible: Vue, duree: number) => {
    arreterAnimation();
    const depart = vue;
    if (!depart || duree <= 0) {
      appliquer(cible);
      signalerFin();
      return;
    }
    const debut = performance.now();
    const avancer = (instant: number) => {
      const avance = Math.min(1, (instant - debut) / duree);
      const lissee = 1 - (1 - avance) ** 3;
      appliquer({
        cx: depart.cx + (cible.cx - depart.cx) * lissee,
        cy: depart.cy + (cible.cy - depart.cy) * lissee,
        echelle: depart.echelle * (cible.echelle / depart.echelle) ** lissee,
      });
      if (avance < 1) {
        animation = requestAnimationFrame(avancer);
        return;
      }
      animation = null;
      signalerFin();
    };
    animation = requestAnimationFrame(avancer);
  };

  const versPlan = (ecran: PointEcran, v: Vue): PointPlan => ({
    x: v.cx + (ecran.x - taille.largeur / 2) / v.echelle,
    y: v.cy + (ecran.y - taille.hauteur / 2) / v.echelle,
  });

  const vueAutour = (
    ecran: PointEcran,
    point: PointPlan,
    echelle: number
  ): Vue => {
    const bornee = borner(echelle, echelleMin, echelleMin * ZOOM_MAX);
    return {
      echelle: bornee,
      cx: point.x - (ecran.x - taille.largeur / 2) / bornee,
      cy: point.y - (ecran.y - taille.hauteur / 2) / bornee,
    };
  };

  const positionDans = (evenement: {
    clientX: number;
    clientY: number;
  }): PointEcran => {
    const rect = conteneur?.getBoundingClientRect();
    return {
      x: evenement.clientX - (rect?.left ?? 0),
      y: evenement.clientY - (rect?.top ?? 0),
    };
  };

  const mettreAJourEchelleMin = () => {
    const pretAvant = estPret();
    echelleMin =
      ensemble && taille.largeur > 0 && taille.hauteur > 0
        ? calculerEchelle(ensemble.cadre, ensemble.marges, taille)
        : 0;
    if (vue) appliquer(vue);
    if (estPret() !== pretAvant) rappels?.surPret(estPret());
  };

  const calculerVue = (
    cadre: CadrePlan,
    { marges, zoomMax = ZOOM_MAX }: OptionsCadrage
  ): Vue => {
    const echelle = borner(
      calculerEchelle(cadre, marges, taille),
      echelleMin,
      echelleMin * zoomMax
    );
    const centreX =
      marges.gauche + (taille.largeur - marges.gauche - marges.droite) / 2;
    const centreY =
      marges.haut + (taille.hauteur - marges.haut - marges.bas) / 2;
    return {
      echelle,
      cx:
        cadre.x + cadre.largeur / 2 - (centreX - taille.largeur / 2) / echelle,
      cy:
        cadre.y + cadre.hauteur / 2 - (centreY - taille.hauteur / 2) / echelle,
    };
  };

  const zoomer = (facteur: number) => {
    if (!vue) return;
    animerVers(
      bornerVue({ ...vue, echelle: vue.echelle * facteur }),
      DUREE_ZOOM
    );
  };

  const debuterPincement = () => {
    if (!vue) return;
    const [a, b] = [...pointeurs.values()];
    pincement = {
      distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      echelle: vue.echelle,
      point: versPlan({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, vue),
    };
    glisse = null;
  };

  const surRoulette = (evenement: WheelEvent) => {
    if (!vue) return;
    evenement.preventDefault();
    arreterAnimation();
    const facteur =
      evenement.deltaMode === 1 ? 0.05 : evenement.deltaMode === 2 ? 1 : 0.002;
    const delta = -evenement.deltaY * facteur * (evenement.ctrlKey ? 10 : 1);
    const ecran = positionDans(evenement);
    appliquer(vueAutour(ecran, versPlan(ecran, vue), vue.echelle * 2 ** delta));
    programmerFin();
  };

  const surAppui = (evenement: PointerEvent) => {
    if (!vue || (evenement.pointerType === 'mouse' && evenement.button !== 0)) {
      return;
    }
    arreterAnimation();
    const position = positionDans(evenement);
    pointeurs.set(evenement.pointerId, position);
    if (pointeurs.size === 1) {
      plusieursDoigts = false;
      glisse = { depart: position, vue, actif: false, cible: evenement.target };
      return;
    }
    plusieursDoigts = true;
    if (pointeurs.size === 2) debuterPincement();
  };

  const surDeplacement = (evenement: PointerEvent) => {
    if (!vue || !pointeurs.has(evenement.pointerId)) return;
    const position = positionDans(evenement);
    pointeurs.set(evenement.pointerId, position);
    if (pincement && pointeurs.size >= 2) {
      const [a, b] = [...pointeurs.values()];
      appliquer(
        vueAutour(
          { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          pincement.point,
          (pincement.echelle * Math.hypot(a.x - b.x, a.y - b.y)) /
            pincement.distance
        )
      );
      programmerFin();
      return;
    }
    if (!glisse) return;
    const dx = position.x - glisse.depart.x;
    const dy = position.y - glisse.depart.y;
    if (!glisse.actif) {
      if (Math.hypot(dx, dy) < SEUIL_GLISSE) return;
      glisse.actif = true;
      if (conteneur) conteneur.dataset.glisse = 'true';
      if (evenement.pointerType === 'mouse') {
        conteneur?.setPointerCapture(evenement.pointerId);
      }
    }
    appliquer({
      ...glisse.vue,
      cx: glisse.vue.cx - dx / glisse.vue.echelle,
      cy: glisse.vue.cy - dy / glisse.vue.echelle,
    });
    programmerFin();
  };

  const surRelache = (evenement: PointerEvent) => {
    if (!pointeurs.delete(evenement.pointerId)) return;
    if (pointeurs.size < 2) pincement = null;
    if (pointeurs.size === 1 && vue) {
      const [reste] = pointeurs.values();
      glisse = { depart: reste, vue, actif: true, cible: null };
      return;
    }
    if (pointeurs.size > 0) return;
    const termine = glisse;
    glisse = null;
    if (conteneur) delete conteneur.dataset.glisse;
    if (termine?.actif || plusieursDoigts) {
      programmerFin();
      return;
    }
    if (evenement.type === 'pointerup' && termine?.cible instanceof Element) {
      rappels?.surClic(termine.cible);
    }
  };

  const surTouche = (evenement: KeyboardEvent) => {
    if (!vue || evenement.target !== conteneur) return;
    const fleche = FLECHES[evenement.key];
    if (fleche) {
      evenement.preventDefault();
      arreterAnimation();
      appliquer({
        ...vue,
        cx: vue.cx + (fleche[0] * PAS_CLAVIER) / vue.echelle,
        cy: vue.cy + (fleche[1] * PAS_CLAVIER) / vue.echelle,
      });
      programmerFin();
      return;
    }
    if (evenement.key === '+' || evenement.key === '=') {
      evenement.preventDefault();
      zoomer(2);
    } else if (evenement.key === '-') {
      evenement.preventDefault();
      zoomer(0.5);
    }
  };

  const bloquerZoomDePage = (evenement: Event) => evenement.preventDefault();

  return {
    attacher: (
      nouveauConteneur: HTMLElement,
      nouveauSvg: SVGSVGElement,
      nouveauxRappels: Rappels
    ) => {
      conteneur = nouveauConteneur;
      svg = nouveauSvg;
      rappels = nouveauxRappels;
      const observateur = new ResizeObserver(([entree]) => {
        taille = {
          largeur: entree.contentRect.width,
          hauteur: entree.contentRect.height,
        };
        mettreAJourEchelleMin();
        if (vue) signalerFin();
      });
      observateur.observe(nouveauConteneur);
      nouveauConteneur.addEventListener('wheel', surRoulette, {
        passive: false,
      });
      nouveauConteneur.addEventListener('pointerdown', surAppui);
      nouveauConteneur.addEventListener('pointermove', surDeplacement);
      nouveauConteneur.addEventListener('pointerup', surRelache);
      nouveauConteneur.addEventListener('pointercancel', surRelache);
      nouveauConteneur.addEventListener('keydown', surTouche);
      nouveauConteneur.addEventListener('gesturestart', bloquerZoomDePage);
      return () => {
        observateur.disconnect();
        nouveauConteneur.removeEventListener('wheel', surRoulette);
        nouveauConteneur.removeEventListener('pointerdown', surAppui);
        nouveauConteneur.removeEventListener('pointermove', surDeplacement);
        nouveauConteneur.removeEventListener('pointerup', surRelache);
        nouveauConteneur.removeEventListener('pointercancel', surRelache);
        nouveauConteneur.removeEventListener('keydown', surTouche);
        nouveauConteneur.removeEventListener('gesturestart', bloquerZoomDePage);
        arreterAnimation();
        clearTimeout(finGeste);
        conteneur = null;
        svg = null;
        rappels = null;
      };
    },
    definirEnsemble: (cadre: CadrePlan | null, marges: MargesCadrage) => {
      ensemble = cadre ? { cadre, marges } : null;
      mettreAJourEchelleMin();
    },
    definirLimites: (cadre: CadrePlan | null) => {
      limites = cadre;
      if (vue) appliquer(vue);
    },
    cadrerSur: (cadre: CadrePlan, options: OptionsCadrage, duree: number) => {
      if (!estPret()) return;
      animerVers(calculerVue(cadre, options), duree);
    },
    zoomer,
    abonner: (ecouteur: () => void) => {
      ecouteurs.add(ecouteur);
      return () => {
        ecouteurs.delete(ecouteur);
      };
    },
    versEcran: (point: PointPlan): PointEcran | null =>
      vue
        ? {
            x: (point.x - vue.cx) * vue.echelle + taille.largeur / 2,
            y: (point.y - vue.cy) * vue.echelle + taille.hauteur / 2,
          }
        : null,
    getTaille: () => taille,
  };
};

export type CadrageCarte = ReturnType<typeof createCadrageCarte>;

type Params = {
  cadreEnsemble: CadrePlan | null;
  margesEnsemble: MargesCadrage;
  cadreLimites: CadrePlan | null;
  onFinMouvement: (cadre: CadrePlan) => void;
  onClic: (cible: Element) => void;
};

export const useCadrageCarte = ({
  cadreEnsemble,
  margesEnsemble,
  cadreLimites,
  onFinMouvement,
  onClic,
}: Params) => {
  const [cadrage] = useState(createCadrageCarte);
  const [pret, setPret] = useState(false);
  const conteneurRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const rappelsRef = useRef({ onFinMouvement, onClic });

  useEffect(() => {
    rappelsRef.current = { onFinMouvement, onClic };
  });

  useEffect(() => {
    const conteneur = conteneurRef.current;
    const svg = svgRef.current;
    if (!conteneur || !svg) return;
    return cadrage.attacher(conteneur, svg, {
      surPret: setPret,
      surFin: (cadre) => rappelsRef.current.onFinMouvement(cadre),
      surClic: (cible) => rappelsRef.current.onClic(cible),
    });
  }, [cadrage]);

  useEffect(() => {
    cadrage.definirEnsemble(cadreEnsemble, margesEnsemble);
  }, [cadrage, cadreEnsemble, margesEnsemble]);

  useEffect(() => {
    cadrage.definirLimites(cadreLimites);
  }, [cadrage, cadreLimites]);

  return { cadrage, pret, conteneurRef, svgRef };
};
