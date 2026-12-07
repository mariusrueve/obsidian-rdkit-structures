/** A piece of a molecular formula as it is typeset: counts as subscripts, the charge as a superscript. */
export interface FormulaPart {
	text: string;
	kind: 'symbol' | 'count' | 'charge';
}

/**
 * Split a formula as the worker writes it ("C9H8O4", "C2H3O2-", "Ca+2") into parts to typeset. The
 * charge is shown magnitude first, with a true minus sign: C₂H₃O₂⁻, Ca²⁺.
 */
export function formulaParts(formula: string): FormulaPart[] {
	const charged = /^(.*?)([+-])(\d*)$/.exec(formula);
	const body = charged?.[1] ?? formula;
	const parts: FormulaPart[] = [];
	for (const [, symbol = '', count = ''] of body.matchAll(/([A-Z][a-z]?|\*)(\d*)/g)) {
		parts.push({ text: symbol, kind: 'symbol' });
		if (count) parts.push({ text: count, kind: 'count' });
	}
	if (charged) parts.push({ text: `${charged[3] ?? ''}${charged[2] === '-' ? '−' : '+'}`, kind: 'charge' });
	return parts;
}
