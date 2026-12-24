// Lo que escucho en Spotify, leído de https://github.com/kittinan/spotify-github-profile
// (servicio libre donde mi cuenta ya está autorizada). La API de Spotify exige Premium
// al dueño de la app y la de Last.fm, una suscripción; este servicio no pide claves.
import type { NowPlaying } from "./types";

const WIDGET = "https://spotify-github-profile.kittinanx.com/api/view";
const UID = "11158627011"; // público: es el de open.spotify.com/user/…

// El proxy de imágenes de GitHub espera pocos segundos: mejor fallar pronto y
// servir la tarjeta de reserva que dejar una imagen rota.
const TIMEOUT = 5000;
const PAUSE_CHECK_DELAY = 700;

async function getWidget(cover: boolean): Promise<string> {
	const query = new URLSearchParams({
		uid: UID,
		theme: "spotify-embed",
		cover_image: String(cover),
		show_offline: "false",
		profanity: "true",
		hide_remaster: "true",
	});
	const res = await fetch(`${WIDGET}?${query}`, { signal: AbortSignal.timeout(TIMEOUT) });
	const body = await res.text();
	// Si la autorización caduca responde 200 con un texto de error en vez del SVG.
	if (!res.ok || !body.includes('class="track-name"')) throw new Error(`${res.status} ${body.slice(0, 120)}`);
	return body;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'" };
const text = (svg: string, className: string) =>
	(svg.match(new RegExp(`class="${className}">([^<]*)<`))?.[1] ?? "").replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? e).trim();

const progress = (svg: string) => svg.match(/class="progress-bar-fill" style="width: ([\d.]+)%/)?.[1];

const cleanTitle = (title: string) => title.replace(/\s*[([](feat|ft|with)\.? [^)\]]*[)\]]/i, "") || title;

/** null si el servicio no responde, la autorización ha caducado o no hay historial. */
export async function getNowPlaying(): Promise<NowPlaying | null> {
	try {
		// El servicio dice «Now playing» también en pausa. Se pide dos veces con un
		// pequeño margen: si el progreso no avanza, es que no está sonando.
		const [svg, later] = await Promise.all([
			getWidget(true),
			new Promise((resolve) => setTimeout(resolve, PAUSE_CHECK_DELAY))
				.then(() => getWidget(false))
				.catch(() => null),
		]);

		const title = cleanTitle(text(svg, "track-name"));
		if (!title) return null;

		const live = text(svg, "status-text") === "Now playing";
		const paused = later !== null && progress(svg) === progress(later);
		const playing = live && !paused;

		const times = svg.match(/<span>(\d+):(\d\d)<\/span>\s*<span>-(\d+):(\d\d)<\/span>/)?.slice(1).map(Number);
		const [m = 0, s = 0, leftM = 0, leftS = 0] = playing && times ? times : [];

		return {
			playing,
			track: {
				title,
				artist: text(svg, "artist-name"),
				cover: svg.match(/class="album-cover" src="(data:image\/jpeg;base64,[A-Za-z0-9+/=]+)"/)?.[1] ?? null,
			},
			elapsed: m * 60 + s,
			left: leftM * 60 + leftS,
		};
	} catch (err) {
		console.error("[spotify]", err);
		return null;
	}
}
