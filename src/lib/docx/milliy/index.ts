import {parseDocxAsos, type DocxInput, type ParsedTest} from '../docxAsos.ts';
import {parseMatematikaDocx} from './matematika.ts';
import type {MilliyDocxParser, MilliyParserOpts} from './umumiy.ts';

const PARSERLAR = new Map<string, MilliyDocxParser>([
  ['Matematika', parseMatematikaDocx],
  // Keyingi bosqichlarning parserlari saqlanadi, matematika oynasida yuklanmaydi.
  ['Fizika', async (input,opts)=>(await import('./fizika.ts')).parseFizikaDocx(input,opts)],
  ['Biologiya', async (input,opts)=>(await import('./biologiya.ts')).parseBiologiyaDocx(input,opts)],
  ['Kimyo', async (input,opts)=>(await import('./kimyo.ts')).parseKimyoDocx(input,opts)],
  ['Tarix', async (input,opts)=>(await import('./tarix.ts')).parseTarixDocx(input,opts)],
]);
export const MILLIY_PARSER_FANLARI = [...PARSERLAR.keys()];
export const milliyParserFani = (fan: unknown) => typeof fan === 'string'
  ? MILLIY_PARSER_FANLARI.find(n => n.toLocaleLowerCase('uz') === fan.trim().toLocaleLowerCase('uz')) ?? null : null;

export async function parseMilliyDocx(input: DocxInput, fan: unknown, opts: MilliyParserOpts = {}): Promise<ParsedTest> {
  const nom = milliyParserFani(fan), parser = nom ? PARSERLAR.get(nom) : null;
  if (parser) return parser(input, opts);
  const raw = await parseDocxAsos(input, {format: 'aralash'});
  return {...raw, ok: false, issues: [...raw.issues, {level: 'error', where: 'Fan', message: 'Bu fan uchun milliy sertifikat Word formati hali qo‘shilmagan. Fanni tanlang.'}]};
}
