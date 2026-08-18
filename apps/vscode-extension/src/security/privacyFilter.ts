export interface RedactionResult {
  text: string;
  redactionCount: number;
  truncated: boolean;
}

const SECRET_FILE_PATTERNS = [
  /(^|\/)\.env(?:\.|$)/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.pypirc$/i,
  /(^|\/)(?:id_rsa|id_ed25519)(?:\.pub)?$/i,
  /\.(?:pem|p12|pfx|key|keystore)$/i,
  /(^|\/)(?:credentials|secrets?)(?:\.|\/|$)/i,
  /(^|\/)(?:node_modules|\.git|\.venv|dist|build)(?:\/|$)/i,
];

const SECRET_PATTERNS = [
  /(?:api[_-]?key|token|password|secret)\s*[:=]\s*['"]?[^\s'"]+/gi,
  /bearer\s+[a-z0-9._~+/=-]+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:sk|ghp|github_pat)_[A-Za-z0-9_-]{16,}\b/g,
  /(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s'"]+/gi,
];

export function isDeniedPath(relativePath: string): boolean {
  const normalized = relativePath.replaceAll('\\', '/');
  return SECRET_FILE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function redactAndBound(text: string, maximumCharacters: number): RedactionResult {
  let redactionCount = 0;
  let result = text;
  for (const pattern of SECRET_PATTERNS) {
    result = result.replace(pattern, () => {
      redactionCount += 1;
      return '[REDACTED]';
    });
  }

  const truncated = result.length > maximumCharacters;
  if (truncated) {
    result = `${result.slice(0, maximumCharacters)}\n[TRUNCATED]`;
  }
  return { text: result, redactionCount, truncated };
}
