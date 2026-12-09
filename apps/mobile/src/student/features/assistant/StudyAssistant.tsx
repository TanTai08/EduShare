import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette } from '../../Workspace';
import { Button } from '../../ui';
import type { AiTurn } from '../../models';

const prompts = ['Tìm đề thi PDF miễn phí', 'Có giáo trình cấu trúc dữ liệu không?', 'Tìm slide lập trình Java'];

export function StudyAssistant({ question, change, turns, busy, submit, onSource }: {
  question: string; change: (question: string) => void; turns: AiTurn[];
  busy: boolean; submit: () => void; onSource: (id: string) => void;
}) {
  return <>
    <View style={s.intro}>
      <View style={s.icon}><Ionicons name="sparkles-outline" size={23} color="#5542ae" /></View>
      <View style={s.copy}>
        <Text style={s.title}>Tìm tài liệu bằng câu hỏi</Text>
        <Text style={s.body}>Nhập môn học, loại tài liệu hoặc chủ đề bạn muốn ôn. Gợi ý dựa trên danh mục EduShare.</Text>
      </View>
    </View>
    <View style={s.panel}>
      <TextInput accessibilityLabel="Câu hỏi về tài liệu" multiline maxLength={1000}
        placeholder="Ví dụ: cho mình đề thi xác suất miễn phí…" placeholderTextColor={palette.muted}
        style={s.input} value={question} onChangeText={change} editable={!busy} />
      <View style={s.actions}>
        <Button caption={busy ? 'Đang tìm tài liệu…' : 'Tìm tài liệu'} onPress={submit} disabled={busy || !question.trim()} />
      </View>
      {!turns.length && <View style={s.prompts}>{prompts.map(prompt =>
        <Pressable key={prompt} accessibilityRole="button" disabled={busy} onPress={() => change(prompt)}
          style={({ pressed }) => [s.prompt, pressed && s.pressed]}>
          <Text style={s.promptText}>{prompt}</Text>
        </Pressable>)}</View>}
    </View>
    {turns.map((turn, index) => <View key={index} style={s.panel} accessibilityLiveRegion={index === turns.length - 1 ? 'polite' : 'none'}>
      <Text style={s.question}>{turn.question}</Text>
      {turn.mode && <Text style={s.mode}>{turn.mode === 'ai' ? 'Trả lời bằng AI' : 'Kết quả từ danh mục'}</Text>}
      <Text style={s.body}>{turn.answer}</Text>
      {turn.sources.map(source => <Pressable key={source.id} accessibilityRole="button"
        accessibilityLabel={'Mở tài liệu ' + source.title} onPress={() => onSource(source.id)} style={s.source}>
        <Ionicons name="document-text-outline" size={19} color="#5542ae" />
        <Text style={[s.promptText, s.copy]}>{source.title}</Text>
        <Ionicons name="arrow-forward" size={16} color={palette.navy} />
      </Pressable>)}
    </View>)}
  </>;
}

const s = StyleSheet.create({
  intro: { flexDirection: 'row', gap: 13, alignItems: 'center', padding: 17, borderRadius: 16,
    backgroundColor: '#efedff', borderWidth: 1, borderColor: '#e2ddfb' },
  icon: { width: 41, height: 41, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#e1dbfb' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 21, fontWeight: '900', color: palette.ink, marginBottom: 4 },
  body: { fontSize: 14, lineHeight: 22, color: palette.muted },
  panel: { gap: 11, padding: 15, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line },
  input: { minHeight: 68, color: palette.ink, backgroundColor: '#f4f6fb', borderWidth: 1,
    borderColor: palette.line, borderRadius: 10, padding: 11, fontSize: 15, textAlignVertical: 'top' },
  actions: { alignItems: 'flex-end' },
  prompts: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  prompt: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, backgroundColor: '#f1efff', borderRadius: 8 },
  pressed: { opacity: 0.7 },
  promptText: { color: '#382e74', fontWeight: '700', fontSize: 13 },
  question: { color: palette.ink, fontWeight: '800', fontSize: 17 },
  mode: { color: '#5542ae', fontWeight: '700', fontSize: 12 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 10, borderRadius: 9, backgroundColor: '#f4f2ff' },
});
