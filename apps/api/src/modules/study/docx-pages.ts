import { load } from 'cheerio';
import mammoth from 'mammoth';
import { fail } from '../../middlewares/errors.js';

export const docxPaginationVersion = 1;
const maxCharacters = 2200;
const maxWords = 450;
const maxPages = 150;
const omitImage = mammoth.images.imgElement(async () => ({ src: '' }));

export async function extractDocxPages(buffer: Buffer) {
  const html = await mammoth.convertToHtml({ buffer }, {
    externalFileAccess: false,
    includeEmbeddedStyleMap: false,
    convertImage: omitImage,
    styleMap: ["br[type='page'] => br.edushare-page-break:fresh"],
  }).catch(() => fail(422, 'EduShare không đọc được nội dung DOCX này.'));

  const $ = load(html.value);
  $('br.edushare-page-break').replaceWith('\f');
  $('br').replaceWith('\n');
  $('li').prepend('• ');
  $('p, h1, h2, h3, h4, h5, h6, li, tr, blockquote').append('\n\n');
  $('td, th').append(' ');
  return paginateDocxText($('body').text());
}

export function paginateDocxText(text: string) {
  if (!text.trim()) return fail(422, 'DOCX này chưa có văn bản có thể hiển thị. Hãy tải tệp gốc để xem.');

  const pages: { page: number; text: string }[] = [];
  const add = (value: string) => {
    if (pages.length >= maxPages) return fail(422, 'Trình đọc hỗ trợ DOCX tối đa 150 trang văn bản.');
    pages.push({ page: pages.length + 1, text: value.trim() });
  };

  for (const part of text.split('\f')) {
    const section = part.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    let current = '';
    let words = 0;
    for (const [token] of section.matchAll(/\s*\S+/gu)) {
      if (current && (current.length + token.length > maxCharacters || words >= maxWords)) {
        add(current);
        current = '';
        words = 0;
      }
      const word = current ? token : token.trimStart();
      if (word.length <= maxCharacters) {
        current += word;
      } else {
        const characters = Array.from(word);
        let offset = 0;
        while (characters.length - offset > maxCharacters) {
          add(characters.slice(offset, offset + maxCharacters).join(''));
          offset += maxCharacters;
        }
        current = characters.slice(offset).join('');
      }
      words++;
    }
    add(current);
  }
  return { pages, pageCount: pages.length };
}
