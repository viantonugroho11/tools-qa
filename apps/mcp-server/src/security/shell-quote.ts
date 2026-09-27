/**
 * POSIX single-quote a value for safe interpolation into `/bin/sh -c` strings.
 * Everything inside single quotes is literal; embedded quotes become '\''.
 */
export function shq(value: string): string {
  if (value === "") return "''";
  if (/^[A-Za-z0-9_./:=@%+,-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
