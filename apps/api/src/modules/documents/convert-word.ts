// Chuyển tài liệu Word sang PDF để đọc trên ứng dụng.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { PDFParse } from 'pdf-parse';
import { hasPdfHeader } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';

const run = promisify(execFile);
export const convertedPdfMaxMiB = 14;
export const convertedPdfMaxBytes = convertedPdfMaxMiB * 1024 * 1024;
const officeEnvironment = /^(PATH|HOME|LANG|LC_.*|TMPDIR|TMP|TEMP|SYSTEMROOT|WINDIR|SYSTEMDRIVE|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES(\(X86\))?|COMSPEC|LD_LIBRARY_PATH|FONTCONFIG_(FILE|PATH)|XDG_(DATA|CONFIG|CACHE)_HOME)$/i;
let activeConversions = 0;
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

export async function convertWord(bytes: Buffer, format: 'doc' | 'docx') {
  if (activeConversions >= 2) return fail(503, 'Máy chủ đang chuyển đổi tài liệu khác. Vui lòng thử lại.');
  activeConversions++;
  let directory: string | undefined;
  try {
    directory = await mkdtemp(join(tmpdir(), 'edushare-word-'));
    const input = join(directory, 'document.' + format);
    const profile = join(directory, 'profile');
    const config = join(profile, 'user');
    const output = join(directory, 'document.pdf');
    await mkdir(config, { recursive: true });
    await Promise.all([
      writeFile(input, bytes),
      writeFile(join(config, 'registrymodifications.xcu'), conversionSettings),
    ]);
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => officeEnvironment.test(name)));
    await run(executable(), [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--norestore',
      '--convert-to', 'pdf:writer_pdf_Export', '--outdir', directory, input],
    { cwd: directory, env, timeout: 60_000, killSignal: 'SIGKILL', windowsHide: true, maxBuffer: 100_000 }).catch((error: NodeJS.ErrnoException & { killed?: boolean }) => {
      if (error.code === 'ENOENT') return fail(503, 'Máy chủ cần LibreOffice để chuyển Word sang PDF.');
      if (error.killed) return fail(422, 'Chuyển Word sang PDF quá thời gian. Hãy nén ảnh hoặc chia tài liệu rồi thử lại.');
      return fail(422, 'EduShare chưa thể chuyển tệp Word này sang PDF.');
    });
    const metadata = await stat(output).catch(() => fail(422, 'EduShare chưa thể chuyển tệp Word này sang PDF.'));
    if (metadata.size > convertedPdfMaxBytes) return fail(422, `PDF sau khi chuyển đổi vượt quá ${convertedPdfMaxMiB} MiB. Hãy nén ảnh hoặc chia tài liệu.`);
    const pdf = await readFile(output);
    if (!hasPdfHeader(pdf)) return fail(422, 'EduShare chưa thể chuyển tệp Word này sang PDF.');
    const parser = new PDFParse({ data: new Uint8Array(pdf), isEvalSupported: false });
    try {
      const info = await parser.getInfo().catch(() => fail(422, 'EduShare chưa thể đọc PDF sau khi chuyển đổi.'));
      if (!info.total) return fail(422, 'Bản PDF sau khi chuyển đổi không có trang nào.');
      if (info.total > 150) return fail(422, 'Tài liệu sau khi chuyển đổi vượt quá 150 trang.');
      return pdf;
    } finally {
      await parser.destroy();
    }
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => undefined);
    activeConversions--;
  }
}
