export function brewGrade(quality: number, perfect: boolean, wrong: number): number {
  if (perfect) return 4;
  if (quality >= 1.32 && wrong === 0) return 3;
  if (quality >= 1.02) return 2;
  if (quality >= .70) return 1;
  return 0;
}

export function pourScore(error: number, band: number, stabilityScore: number, penalty: number): { grade: string; points: number; perfect: boolean } {
  if (error <= band * .4 && stabilityScore >= .79) return { grade: '🌟 ¡Capa perfecta!', points: .14, perfect: true };
  if (error <= band && stabilityScore >= .67) return { grade: '✅ Vertido correcto', points: .065, perfect: false };
  if (error <= band + 7) return { grade: '🟠 Vertido irregular', points: -penalty * .36, perfect: false };
  return { grade: '❌ Cantidad fuera del objetivo', points: -penalty, perfect: false };
}

export function finishScore(diff: number, span: number): { label: string; points: number; perfect: boolean } {
  if (diff < span * .32) return { label: '🌟 Acabado perfecto', points: .28, perfect: true };
  if (diff < span) return { label: '✅ Buen acabado', points: .11, perfect: false };
  if (diff < span + 12) return { label: '🟠 Acabado aceptable', points: -.12, perfect: false };
  return { label: '❌ Acabado fallido', points: -.32, perfect: false };
}
