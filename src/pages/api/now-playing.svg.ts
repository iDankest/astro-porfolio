// Tarjeta «qué estoy escuchando» para el README de github.com/iDankest.
// No se enlaza desde la web; la URL es pública porque GitHub tiene que cargarla.
import type { APIRoute } from "astro";
import { renderCard } from "../../lib/now-playing/card";
import { getLanguages } from "../../lib/now-playing/languages";
import { getNowPlaying } from "../../lib/now-playing/spotify";

export const prerender = false;

export const GET: APIRoute = async () => {
	const [now, languages] = await Promise.all([getNowPlaying(), getLanguages()]);
	return new Response(renderCard(now, languages), {
		headers: {
			"Content-Type": "image/svg+xml; charset=utf-8",
			// GitHub ignora `no-cache` y guarda la imagen minutos; `s-maxage=1` sí lo respeta.
			// Netlify la retiene 5 s para no saturar al servicio.
			"Cache-Control": "max-age=0, s-maxage=1",
			"Netlify-CDN-Cache-Control": "public, max-age=5",
			"X-Robots-Tag": "noindex",
		},
	});
};
