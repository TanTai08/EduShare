// OAuth web client IDs are public. A client secret must never go in this module.
export function googleWebClientId(override?: string): string {
  return override?.trim() || '17902318654-o5nhmf42oivb3o714s1h67sts2l0end6.apps.googleusercontent.com';
}
