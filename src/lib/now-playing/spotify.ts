// Datos de Spotify para la tarjeta del README de GitHub (/api/spotify.svg).
import type { NowPlaying, Track } from "./types";

const { SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN } = import.meta.env;

// El proxy de imágenes de GitHub espera pocos segundos: mejor fallar pronto y
// servir la tarjeta de reserva que dejar una imagen rota.
const TIMEOUT = 2500;

let cachedToken: { value: string; expires: number } | null = null;

async function getAccessToken(): Promise<string> {
	if (cachedToken && cachedToken.expires > Date.now()) return cachedToken.value;
	const res = await fetch("https://accounts.spotify.com/api/token", {
		method: "POST",
		headers: { Authorization: `Basic ${btoa(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`)}` },
		body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: SPOTIFY_REFRESH_TOKEN }),
		signal: AbortSignal.timeout(TIMEOUT),
	});
	if (!res.ok) throw new Error(`token: ${res.status}`);
	const data = await res.json();
	cachedToken = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
	return data.access_token;
}

/** Devuelve null si el recurso está vacío (204) o falla: ningún dato suelto debe tumbar la tarjeta. */
async function get(token: string, path: string): Promise<any | null> {
	try {
		const res = await fetch(`https://api.spotify.com/v1/me/${path}`, {
			headers: { Authorization: `Bearer ${token}` },
			signal: AbortSignal.timeout(TIMEOUT),
		});
		if (res.status === 204) return null;
		if (!res.ok) throw new Error(String(res.status));
		return await res.json();
	} catch (err) {
		console.warn(`[spotify] ${path}:`, err);
		return null;
	}
}

// «Canción (feat. X) - Remastered 2011» → «Canción»
const cleanTitle = (title: string) =>
	title.replace(/\s*[([](feat|ft|with)\.? [^)\]]*[)\]]/i, "").replace(/\s+-\s+[^-]*remaster(ed)?.*$/i, "") || title;

function toTrack(item: any): Track | null {
	// La cola y la reproducción también pueden traer episodios de podcast.
	if (!item?.name || !item.artists) return null;
	const images: { url: string; width: number }[] = item.album?.images ?? [];
	const image = images.find((i) => i.width <= 300) ?? images[0];
	return {
		title: cleanTitle(item.name),
		artist: item.artists.map((a: { name: string }) => a.name).join(", "),
		duration: item.duration_ms / 1000,
		cover: image?.url ?? null,
	};
}

const toTracks = (items: any[] | undefined) =>
	(items ?? []).map(toTrack).filter((t): t is Track => t !== null);

async function embedCover(track: Track | undefined): Promise<void> {
	if (!track?.cover) return;
	try {
		const res = await fetch(track.cover, { signal: AbortSignal.timeout(TIMEOUT) });
		if (!res.ok) throw new Error(String(res.status));
		const bytes = Buffer.from(await res.arrayBuffer());
		track.cover = `data:image/jpeg;base64,${bytes.toString("base64")}`;
	} catch (err) {
		console.warn("[spotify] portada:", err);
		track.cover = null;
	}
}

/** null si faltan las claves, Spotify no responde o la cuenta no tiene historial. */
export async function getNowPlaying(): Promise<NowPlaying | null> {
	if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET || !SPOTIFY_REFRESH_TOKEN) return null;
	try {
		const token = await getAccessToken();
		const [current, queue, recent, top] = await Promise.all([
			get(token, "player/currently-playing"),
			get(token, "player/queue"),
			get(token, "player/recently-played?limit=1"),
			get(token, "top/tracks?time_range=short_term&limit=3"),
		]);

		const live = toTrack(current?.item);
		const playing = Boolean(live && current.is_playing);
		// En pausa, `item` es lo último que se escuchó; si no hay sesión, el historial.
		const track = live ?? toTrack(recent?.items?.[0]?.track);
		if (!track) return null;

		const next = playing ? toTracks(queue?.queue).slice(0, 4) : [];
		await Promise.all([embedCover(track), embedCover(next[0])]);

		return {
			playing,
			position: playing ? (current.progress_ms ?? 0) / 1000 : 0,
			track,
			queue: next,
			top: toTracks(top?.items),
		};
	} catch (err) {
		console.error("[spotify]", err);
		return null;
	}
}
