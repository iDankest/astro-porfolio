// Lenguajes más usados en los repos propios con actividad en el último año.
import type { Language } from "./types";

const { GITHUB_STATS_TOKEN } = import.meta.env;

// Reserva si no hay token: medido sobre 10 repos públicos en diciembre de 2026.
const FALLBACK: Language[] = [
	{ name: "TypeScript", percent: 38 },
	{ name: "JavaScript", percent: 20 },
	{ name: "Astro", percent: 20 },
];

const DAY = 24 * 60 * 60 * 1000;
let cached: { value: Language[]; expires: number } | null = null;

const QUERY = `{
	viewer {
		repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
			nodes {
				pushedAt
				languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { totalSize edges { size node { name } } }
			}
		}
	}
}`;

export async function getLanguages(): Promise<Language[]> {
	if (!GITHUB_STATS_TOKEN) return FALLBACK;
	if (cached && cached.expires > Date.now()) return cached.value;
	try {
		const res = await fetch("https://api.github.com/graphql", {
			method: "POST",
			headers: { Authorization: `Bearer ${GITHUB_STATS_TOKEN}`, "User-Agent": "idankest.dev" },
			body: JSON.stringify({ query: QUERY }),
			signal: AbortSignal.timeout(2500),
		});
		if (!res.ok) throw new Error(String(res.status));
		const { data } = await res.json();

		// Cada repo pesa lo mismo: si se sumaran bytes, un solo archivo compilado
		// (keytrends-wp-mcp versiona 1,2 MB de bundle) decidiría el resultado.
		const share = new Map<string, number>();
		let repos = 0;
		for (const repo of data.viewer.repositories.nodes) {
			if (Date.now() - Date.parse(repo.pushedAt) > 365 * DAY || !repo.languages.totalSize) continue;
			repos++;
			for (const { size, node } of repo.languages.edges) {
				share.set(node.name, (share.get(node.name) ?? 0) + size / repo.languages.totalSize);
			}
		}
		if (!repos) return FALLBACK;

		const value = [...share]
			.sort((a, b) => b[1] - a[1])
			.slice(0, 3)
			.map(([name, sum]) => ({ name, percent: Math.round((sum / repos) * 100) }));
		cached = { value, expires: Date.now() + DAY };
		return value;
	} catch (err) {
		console.warn("[languages]", err);
		return FALLBACK;
	}
}
