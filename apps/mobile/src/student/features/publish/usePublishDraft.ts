import { useRef, useState } from 'react';
import { listingTextFields, listingTextKeys, type CoverSuggestion, type ListingTextField, type ListingType } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { blank } from '../../models';

type Draft = typeof blank;
const scanFields = [...listingTextKeys, 'category'] as const;
type ScanField = ListingTextField | 'category';
type ScanPhase = 'idle' | 'picking' | 'scanning' | 'complete' | 'error';
type State = { form: Draft; aiFields: ScanField[]; phase: ScanPhase; feedback: string };
const cleanDraft = (form = blank): State => ({ form, aiFields: [], phase: 'idle', feedback: '' });

export function usePublishDraft(api: Api, pickImage: (camera?: boolean) => Promise<string | undefined>) {
  const [state, setState] = useState(cleanDraft);
  const inFlight = useRef<symbol | null>(null);

  function reset(form = blank) {
    inFlight.current = null;
    setState(cleanDraft(form));
  }

  function formField(key: keyof Draft) {
    return (value: string) => setState(current => ({
      ...current,
      form: { ...current.form, [key]: value },
      aiFields: current.aiFields.filter(field => field !== key),
    }));
  }

  function setFile(fileData: string, fileName: string) {
    setState(current => ({ ...current, form: { ...current.form, fileData, fileName, fileUrl: '' } }));
  }

  function clearSuggestions() {
    setState(current => {
      const form = { ...current.form };
      for (const field of current.aiFields) form[field] = '';
      return cleanDraft(form);
    });
  }

  async function scan(type: ListingType, picker?: () => Promise<string | undefined>) {
    if (inFlight.current) return;
    const request = Symbol();
    inFlight.current = request;
    setState(current => ({ ...current, phase: picker ? 'picking' : 'scanning', feedback: '' }));
    try {
      const cover = picker ? await picker() : state.form.cover;
      if (inFlight.current !== request) return;
      if (!cover) {
        setState(current => ({ ...current, phase: 'idle' }));
        return;
      }
      setState(current => {
        if (cover === current.form.cover) return { ...current, phase: 'scanning' };
        const form = { ...current.form, cover };
        for (const field of current.aiFields) form[field] = '';
        return { ...current, form, aiFields: [], phase: 'scanning' };
      });
      const suggestion = await api<CoverSuggestion>('/ai/cover', 'POST', { cover, type });
      if (inFlight.current !== request) return;
      setState(current => {
        const form = { ...current.form };
        const suggested = scanFields.filter(field => suggestion[field]?.trim());
        const aiFields = current.aiFields.filter(field => suggested.includes(field));
        for (const field of current.aiFields) {
          if (!suggested.includes(field)) form[field] = '';
        }
        let applied = 0;
        for (const field of suggested) {
          if (form[field].trim() && !aiFields.includes(field)) continue;
          form[field] = suggestion[field]?.trim() ?? '';
          if (!aiFields.includes(field)) aiFields.push(field);
          applied++;
        }
        const price = type === 'sale' && suggestion.suggestedPrice && suggestion.referenceCount
          ? ' Giá tham chiếu ' + suggestion.suggestedPrice.toLocaleString('vi-VN') + ' ₫ từ ' + suggestion.referenceCount + ' sách cùng tên.'
          : '';
        const missing = listingTextKeys.filter(field => field !== 'description' && !form[field].trim()).map(field => listingTextFields[field].label.toLocaleLowerCase('vi'));
        const feedback = applied ? 'AI đã điền ' + applied + '/' + scanFields.length + ' trường. ' +
          (missing.length ? 'Bạn cần bổ sung ' + missing.join(', ') + '.' : 'Bạn có thể kiểm tra và chỉnh sửa.')
          : suggested.length ? 'AI đã đọc ảnh. Thông tin bạn nhập được giữ lại.'
            : 'AI chưa đọc rõ thông tin. Bạn có thể chọn ảnh khác hoặc tự nhập.';
        return { ...current, form, aiFields, phase: 'complete', feedback: feedback + price };
      });
    } catch (error) {
      if (inFlight.current === request) setState(current => ({
        ...current, phase: 'error',
        feedback: (error instanceof Error ? error.message : 'Không thể quét ảnh.') + ' Bạn có thể thử lại hoặc tự nhập.',
      }));
    } finally {
      if (inFlight.current === request) inFlight.current = null;
    }
  }

  return {
    ...state, reset, setFile, formField, clearSuggestions,
    scanBusy: state.phase === 'picking' || state.phase === 'scanning',
    chooseCover: (type: ListingType, camera = false) => void scan(type, () => pickImage(camera)),
    rescan: (type: ListingType) => void scan(type),
  };
}
