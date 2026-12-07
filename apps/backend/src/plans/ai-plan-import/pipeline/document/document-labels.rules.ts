/** Normalise la comparaison des libellés sans supprimer leur ponctuation. */
export class DocumentLabels {
  static normalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[\u2018\u2019`]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }
}
