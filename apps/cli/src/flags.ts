export interface Flags {
  _: string[];
  [k: string]: string | boolean | string[];
}

export function parseFlags(argv: string[]): Flags {
  const out: Flags = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split("=", 2) as [string, string | undefined];
      const next = argv[i + 1];
      if (inline !== undefined) out[k] = inline;
      else if (
        next !== undefined &&
        !next.startsWith("--") &&
        ["out", "junit", "workspace", "file", "name", "image", "source"].includes(k)
      ) {
        out[k] = next;
        i++;
      } else out[k] = true;
    } else out._.push(a);
  }
  return out;
}
