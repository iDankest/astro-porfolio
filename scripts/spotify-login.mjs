// Consigue el SPOTIFY_REFRESH_TOKEN. Se ejecuta UNA vez, en tu ordenador:
//   node --env-file=.env scripts/spotify-login.mjs
// Necesita SPOTIFY_CLIENT_ID y SPOTIFY_CLIENT_SECRET en .env, y que la app de
// Spotify tenga esta Redirect URI: http://127.0.0.1:8888/callback
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
	console.error("Faltan SPOTIFY_CLIENT_ID y SPOTIFY_CLIENT_SECRET en .env");
	process.exit(1);
}

const redirect_uri = "http://127.0.0.1:8888/callback";
const state = randomUUID();

const server = createServer(async (req, res) => {
	const url = new URL(req.url, redirect_uri);
	if (url.pathname !== "/callback") return res.writeHead(404).end();
	const code = url.searchParams.get("code");
	if (!code || url.searchParams.get("state") !== state) return res.writeHead(400).end("Autorizacion no valida");

	const token = await fetch("https://accounts.spotify.com/api/token", {
		method: "POST",
		headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}` },
		body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri }),
	}).then((r) => r.json());

	res.end(token.refresh_token ? "Listo, vuelve a la terminal." : "Error, mira la terminal.");
	console.log(token.refresh_token ? `\nSPOTIFY_REFRESH_TOKEN=${token.refresh_token}\n` : token);
	server.close();
	server.closeAllConnections();
}).listen(8888, "127.0.0.1");

const query = new URLSearchParams({
	client_id: id,
	response_type: "code",
	redirect_uri,
	state,
	scope: "user-read-currently-playing user-read-playback-state user-read-recently-played user-top-read",
});
console.log(`Abre este enlace en el navegador:\n\nhttps://accounts.spotify.com/authorize?${query}\n`);
