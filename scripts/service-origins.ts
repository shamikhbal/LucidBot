export function buildAccountOrigin(): string | null {
  return readOrigin("LUCIDBOT_ACCOUNT_ORIGIN", "https:");
}

export function serviceOriginsDefine(): Record<string, string> {
  return {
    __LUCIDBOT_ACCOUNT_ORIGIN__: JSON.stringify(buildAccountOrigin()),
    __LUCIDBOT_SIGNAL_ORIGIN__: JSON.stringify(readOrigin("LUCIDBOT_SIGNAL_ORIGIN", "wss:")),
  };
}

function readOrigin(name: string, protocol: string): string | null {
  const value = process.env[name];
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol !== protocol || url.port !== "" || (value !== url.origin && value !== `${url.origin}/`)) {
    throw new Error(`${name} must be an origin such as ${protocol}//lucidbot.example.com, without a port or a path.`);
  }
  return url.origin;
}
