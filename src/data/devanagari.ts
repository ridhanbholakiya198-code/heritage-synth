const SWARA: Record<string, string> = { Sa: 'सा', Re: 'रे', Ga: 'ग', Ma: 'म', Pa: 'प', Dha: 'ध', Ni: 'नि' };
const BOL: Record<string, string> = { Ka: 'क', Ge: 'घे', Na: 'ना', Tin: 'तिन', Ta: 'ता', Ti: 'ति', Dha: 'धा', Dhin: 'धिन' };

/** Shows swaras and tabla bols in Devanagari; any other label is left as the model wrote it. */
export function devaLabel(label: string, percussion: boolean): string {
  if (percussion) return BOL[label] ?? label;
  const m = /^(Sa|Re|Ga|Ma|Pa|Dha|Ni)(.*)$/.exec(label);
  return m ? SWARA[m[1]] + m[2] : label;
}
