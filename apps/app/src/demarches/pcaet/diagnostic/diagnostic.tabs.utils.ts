import {
  RiFireLine,
  RiFlashlightLine,
  RiHaze2Line,
  RiMap2Line,
  RiSeedlingLine,
  RiSunLine,
} from '@remixicon/react';
import {
  PCAET_DIAGNOSTIC_INDICATEURS,
  PCAET_DIAGNOSTIC_VULNERABILITE,
  type PcaetDiagnostic,
} from '@tet/domain/demarches';
import { IconValue } from '@tet/ui';
import { createElement } from 'react';

type DiagnosticIconName =
  | (typeof PCAET_DIAGNOSTIC_INDICATEURS)[number]['icon']
  | (typeof PCAET_DIAGNOSTIC_VULNERABILITE)['icon'];

/** Icônes nommées par la config du diagnostic (`@tet/domain`) */
const ICON_BY_NAME: Record<DiagnosticIconName, IconValue> = {
  'fire-line': createElement(RiFireLine),
  'flashlight-line': createElement(RiFlashlightLine),
  'haze-2-line': createElement(RiHaze2Line),
  'map-2-line': createElement(RiMap2Line),
  'seedling-line': createElement(RiSeedlingLine),
  'sun-line': createElement(RiSunLine),
};

const getIcon = (name: string): IconValue | undefined =>
  ICON_BY_NAME[name as DiagnosticIconName];

/** Onglet du diagnostic : un parent indicateur, ou la vulnérabilité. */
export type DiagnosticTab = {
  code: string;
  label: string;
  icon?: IconValue;
};

export const isVulnerabiliteTab = (
  tab: DiagnosticTab,
  vulnerabiliteCode: string
): boolean => tab.code === vulnerabiliteCode;

/**
 * Un onglet par élément de `indicateurParentConfigs`, puis la vulnérabilité.
 * L’ordre réglementaire est celui du tableau de config.
 */
export const listDiagnosticTabs = (
  diagnostic: PcaetDiagnostic
): DiagnosticTab[] => [
  ...diagnostic.indicateurParentConfigs.map(({ code, label, icon }) => ({
    code,
    label,
    icon: getIcon(icon),
  })),
  {
    code: diagnostic.vulnerabilite.code,
    label: diagnostic.vulnerabilite.label,
    icon: getIcon(diagnostic.vulnerabilite.icon),
  },
];
