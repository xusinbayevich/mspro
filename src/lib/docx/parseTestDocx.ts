/** Eski import yo'li saqlanadi; milliy fanlar o'z parseriga yo'naltiriladi. */
import {parseDocxAsos, type DocxInput, type DocxAsosOpts, type ParsedTest} from './docxAsos.ts';
import {parseMilliyDocx} from './milliy/index.ts';
export * from './docxAsos.ts';
export type ParseTestOpts = DocxAsosOpts & { toliqVariant?: boolean };
export async function parseTestDocx(input: DocxInput, opts: ParseTestOpts = {}): Promise<ParsedTest> {
  if (opts.format === 'milliy-sertifikat') return parseMilliyDocx(input, opts.subject, opts);
  return parseDocxAsos(input, opts);
}
