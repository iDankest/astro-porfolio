// Lo que escucho, según Last.fm (que lo recibe de Spotify). La API de Spotify
// exige que el dueño de la app tenga Premium, así que no se usa directamente.
import type { NowPlaying, Track } from "./types";

const { LASTFM_API_KEY, LASTFM_USER } = import.meta.env;

// El proxy de imágenes de GitHub espera pocos segundos: mejor fallar pronto y
// servir la tarjeta de reserva que dejar una imagen rota.
const TIMEOUT = 3000;

// Imagen genérica (una estrella gris) que Last.fm devuelve cuando no hay portada.
const NO_COVER = "2a96cbd8b46e442fc41c2b86b821562f";

/** Devuelve null si falla: ningún dato suelto debe tumbar la tarjeta. */
async function get(method: string, params: Record<string, string>): Promise<any | null> {
	const query = new URLSearchParams({
		method,
		user: LASTFM_USER,
		api_key: LASTFM_API_KEY,
		format: "json",
		...params,
	});
	try {
		const res = await fetch(`https://ws.audioscrobbler.com/2.0/?${query}`, {
			headers: { "User-Agent": "idankest.dev" },
			signal: AbortSignal.timeout(TIMEOUT),
		});
		// Los errores llegan como { error, message }, a veces con estado 200.
		const data = await res.json();
		if (!res.ok || data.error) throw new Error(`${res.status} ${data.message ?? ""}`);
		return data;
	} catch (err) {
		console.warn(`[lastfm] ${method}:`, err);
		return null;
	}
}

// «Canción (feat. X) - Remastered 2011» → «Canción»
const cleanTitle = (title: string) =>
	title.replace(/\s*[([](feat|ft|with)\.? [^)\]]*[)\]]/i, "").replace(/\s+-\s+[^-]*remaster(ed)?.*$/i, "") || title;

function toTrack(item: any): Track {
	const image: string = item.image?.find((i: { size: string }) => i.size === "extralarge")?.["#text"] ?? "";
	return {
		title: cleanTitle(item.name),
		// El historial trae el artista en `#text`; el top, en `name`.
		artist: item.artist?.["#text"] ?? item.artist?.name ?? "",
		cover: image && !image.includes(NO_COVER) ? image : null,
	};
}

// Con un solo elemento, Last.fm devuelve el objeto en vez de una lista.
const toList = (value: any): any[] => (value ? [value].flat() : []);

const isSame = (a: Track, b: Track) => a.title === b.title && a.artist === b.artist;

async function embedCover(track: Track | undefined): Promise<void> {
	if (!track?.cover) return;
	try {
		const res = await fetch(track.cover, { signal: AbortSignal.timeout(TIMEOUT) });
		const type = res.headers.get("content-type") ?? "";
		if (!res.ok || !/^image\/[a-z]+$/.test(type)) throw new Error(`${res.status} ${type}`);
		const bytes = Buffer.from(await res.arrayBuffer());
		track.cover = `data:${type};base64,${bytes.toString("base64")}`;
	} catch (err) {
		console.warn("[lastfm] portada:", err);
		track.cover = null;
	}
}

/** null si faltan las claves, Last.fm no responde o la cuenta no tiene historial. */
export async function getNowPlaying(): Promise<NowPlaying | null> {
	if (!LASTFM_API_KEY || !LASTFM_USER) return null;
	const [history, chart] = await Promise.all([
		get("user.getrecenttracks", { limit: "15" }),
		get("user.gettoptracks", { period: "1month", limit: "3" }),
	]);

	const items = toList(history?.recenttracks?.track);
	if (!items.length) return null;

	const playing = items[0]["@attr"]?.nowplaying === "true";
	const [track, ...rest] = items
		.map(toTrack)
		.filter((t, i, all) => all.findIndex((other) => isSame(t, other)) === i);

	// La anterior también necesita portada: la animación empieza por ella.
	await Promise.all([embedCover(track), playing ? embedCover(rest[0]) : null]);

	return { playing, track, recent: rest.slice(0, 3), top: toList(chart?.toptracks?.track).map(toTrack) };
}
