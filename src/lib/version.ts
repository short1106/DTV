/** Ist `neu` eine höhere Version als `alt`? „v1.10.0" schlägt „1.9.3". */
export function istNeuer(neu: string, alt: string): boolean {
  const teile = (v: string): number[] => v.replace(/^v/i, '').split(/[.-]/).slice(0, 3).map((t) => parseInt(t, 10) || 0);
  const a = teile(neu);
  const b = teile(alt);
  for (let i = 0; i < 3; i++) {
    const unterschied = (a[i] ?? 0) - (b[i] ?? 0);
    if (unterschied) return unterschied > 0;
  }
  return false;
}
