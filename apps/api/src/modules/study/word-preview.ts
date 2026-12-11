import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { hasPdfHeader } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';

const run = promisify(execFile);
const maxPreviewBytes = 20_000_000;
const conversionSettings = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
  <item oor:path="/org.openoffice.Office.Common/Security/Scripting">
    <prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>
  </item>
  <item oor:path="/org.openoffice.Office.Writer/Content/Update">
    <prop oor:name="Link" oor:op="fuse"><value>2</value></prop>
    <prop oor:name="Field" oor:op="fuse"><value>false</value></prop>
    <prop oor:name="Chart" oor:op="fuse"><value>false</value></prop>
  </item>
</oor:items>`;

function executable() {
  if (process.env.LIBREOFFICE_PATH) return process.env.LIBREOFFICE_PATH;
  if (process.platform === 'win32') {
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
      if (!root) continue;
      const candidate = join(root, 'LibreOffice', 'program', 'soffice.com');
      if (existsSync(candidate)) return candidate;
    }
  }
  return 'soffice';
}

async function convertWord(bytes: Buffer, format: 'doc' | 'docx') {
  const directory = await mkdtemp(join(tmpdir(), 'edushare-word-'));
  try {
    const input = join(directory, 'document.' + format);
    const profile = join(directory, 'profile');
    const config = join(profile, 'user');
    const output = join(directory, 'document.pdf');
    await mkdir(config, { recursive: true });
    await Promise.all([
      writeFile(input, bytes),
      writeFile(join(config, 'registrymodifications.xcu'), conversionSettings),
    ]);
    await run(executable(), [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless',
      '--convert-to', 'pdf:writer_pdf_Export', '--outdir', directory, input],
    { timeout: 30_000, windowsHide: true, maxBuffer: 100_000 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return fail(503, 'Máy chủ chưa cài LibreOffice để xem tệp Word.');
      return fail(422, 'EduShare chưa thể tạo bản xem trước cho tệp Word này.');
    });
    const metadata = await stat(output).catch(() => fail(422, 'EduShare chưa thể tạo bản xem trước cho tệp Word này.'));
    if (metadata.size > maxPreviewBytes) return fail(422, 'Bản xem trước Word vượt quá dung lượng cho phép.');
    const pdf = await readFile(output);
    if (!hasPdfHeader(pdf)) return fail(422, 'EduShare chưa thể tạo bản xem trước cho tệp Word này.');
    return pdf;
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}

const previews = new Map<string, { bytes: Buffer; expires: number }>();
const pending = new Map<string, Promise<Buffer>>();

export async function wordPreview(key: string, format: 'doc' | 'docx', read: () => Promise<Buffer>) {
  const cached = previews.get(key);
  if (cached && cached.expires > Date.now()) return cached.bytes;
  previews.delete(key);
  const current = pending.get(key);
  if (current) return current;
  if (pending.size >= 2) return fail(503, 'Trình đọc tài liệu đang bận. Hãy thử lại.');
  const task = read().then(bytes => convertWord(bytes, format));
  pending.set(key, task);
  try {
    const bytes = await task;
    if (previews.size >= 3) {
      const oldest = previews.keys().next().value;
      if (oldest !== undefined) previews.delete(oldest);
    }
    previews.set(key, { bytes, expires: Date.now() + 5 * 60_000 });
    return bytes;
  } finally {
    pending.delete(key);
  }
}
