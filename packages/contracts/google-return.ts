// Always return to the app root. Never accept a destination supplied by a browser.
export const googleReturn = 'edushare:///';

export function readGoogleReturn(url: string, challenge: string) {
  const prefix = googleReturn + '#google=' + challenge + '.';
  if (!url.startsWith(prefix)) return null;
  const grant = url.slice(prefix.length);
  return /^[a-f0-9]{64}$/.test(grant) ? grant : null;
}
