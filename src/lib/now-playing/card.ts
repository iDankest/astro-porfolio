// Dibuja la tarjeta como SVG animado, solo con CSS: dentro de un <img> no hay
// JavaScript y GitHub bloquea las fuentes, así que el texto se convierte en trazos.
import opentype from "opentype.js";
import interExtraBold from "@fontsource/inter/files/inter-latin-800-normal.woff?inline";
import interSemiBold from "@fontsource/inter/files/inter-latin-600-normal.woff?inline";
import jetBrainsMono from "../../assets/fonts/JetBrainsMono-Regular.ttf?inline";
import type { Language, NowPlaying, Track } from "./types";

const LIME = "#c6ff00";
const CREAM = "#f4efe6";
const DIM = "#8b8b90";
const INK = "#0a0a0b";
const RAIL = "#2a2a2e";

const loadFont = (dataUri: string) => {
	const bytes = Buffer.from(dataUri.slice(dataUri.indexOf(",") + 1), "base64");
	return opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};
const HEAVY = loadFont(interExtraBold);
const SEMI = loadFont(interSemiBold);
const MONO = loadFont(jetBrainsMono);
type Font = typeof HEAVY;

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const covers = (font: Font, text: string) => [...text].every((c) => font.charToGlyph(c).index !== 0);

function measure(font: Font, text: string, size: number, spacing = 0): number {
	let width = 0;
	for (const c of text) {
		// Sin glifo (japonés, coreano, emoji…) se dibuja con la fuente del sistema: ancho estimado.
		const glyph = font.charToGlyph(c);
		width += (glyph.index ? ((glyph.advanceWidth ?? 0) * size) / font.unitsPerEm : size) + spacing;
	}
	return width;
}

function fit(font: Font, text: string, size: number, max: number, spacing = 0): string {
	if (measure(font, text, size, spacing) <= max) return text;
	const chars = [...text];
	while (chars.length && measure(font, `${chars.join("")}…`, size, spacing) > max) chars.pop();
	return `${chars.join("").trimEnd()}…`;
}

function draw(font: Font, text: string, x: number, y: number, size: number, fill: string, spacing = 0): string {
	if (!covers(font, text)) {
		const weight = font === MONO ? 400 : 700;
		return `<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-weight="${weight}" font-size="${size}" fill="${fill}">${escapeXml(text)}</text>`;
	}
	let d = "";
	for (const c of text) {
		const glyph = font.charToGlyph(c);
		d += glyph.getPath(x, y, size).toPathData(1);
		x += ((glyph.advanceWidth ?? 0) * size) / font.unitsPerEm + spacing;
	}
	return `<path fill="${fill}" d="${d}"/>`;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const round = (n: number) => Number(n.toFixed(2));

// ── Portada y disco ──────────────────────────────────────────────────────────
const DISC_X = 182;
const HIDDEN = -68; // desplazamiento que esconde el disco tras la portada

const cover = (track: Track) =>
	track.cover
		? `<image href="${track.cover}" x="28" y="28" width="164" height="164" preserveAspectRatio="xMidYMid slice" filter="url(#duo)"/>`
		: `<rect x="28" y="28" width="164" height="164" fill="${LIME}"/><g fill="none" stroke="${INK}" stroke-linecap="round"><path stroke-width="12" d="M68 88q43-13 84 8"/><path stroke-width="10" d="M72 113q37-10 71 8"/><path stroke-width="8" d="M76 136q31-8 58 7"/></g>`;

const disc = () => {
	const grooves = [70, 64, 58, 52, 46, 40]
		.map((r) => `<circle cx="${DISC_X}" cy="110" r="${r}" fill="none" stroke="#fff" stroke-opacity=".12"/>`)
		.join("");
	return `<g clip-path="url(#right)"><g class="slide"><g class="spin"><circle cx="${DISC_X}" cy="110" r="76" fill="#121214" stroke="#4a4a50"/>${grooves}<path d="M${DISC_X} 110l-26-71a76 76 0 0 1 42-3ZM${DISC_X} 110l26 71a76 76 0 0 1-42 3Z" fill="${CREAM}" opacity=".16"/><circle cx="${DISC_X}" cy="110" r="30" fill="${LIME}"/><path d="M${DISC_X} 88a22 22 0 0 1 22 22" fill="none" stroke="${INK}" stroke-width="3"/><circle cx="${DISC_X}" cy="110" r="5" fill="${INK}"/></g></g><rect x="190" y="50" width="12" height="120" fill="url(#shade)"/></g>`;
};

// ── Título, artista y progreso ───────────────────────────────────────────────
function info(track: Track, x: number, progress: string | null): string {
	const max = 596 - x;
	const size = [44, 38, 32, 28].find((s) => measure(HEAVY, track.title, s, -s / 32) <= max - 16) ?? 28;
	const spacing = -size / 32;
	const title = fit(HEAVY, track.title, size, max - 16, spacing);
	const y = progress === null ? 112 : 102;
	const dot = round(size / 4.4);
	const end = x + measure(HEAVY, title, size, spacing) + 3;

	let out = draw(HEAVY, title, x - 2, y, size, CREAM, spacing);
	if (title === track.title) out += `<rect x="${round(end)}" y="${y - dot}" width="${dot}" height="${dot}" fill="${LIME}"/>`;
	out += draw(MONO, fit(MONO, track.artist, 19, max), x, y + 32, 19, LIME);
	if (progress !== null) {
		out += `<rect x="${x}" y="164" width="250" height="4" rx="2" fill="${RAIL}"/><g clip-path="url(#bar)"><rect class="${progress}" x="${x}" y="164" width="250" height="4" rx="2" fill="${LIME}"/></g>`;
		out += draw(MONO, clock(track.duration), x + 262, 171, 13, DIM);
	}
	return out;
}

// ── Paneles rotatorios de la derecha ─────────────────────────────────────────
const PANEL_SECONDS = 5;

const songs = (tracks: Track[]) =>
	tracks
		.slice(0, 3)
		.map((t, i) => {
			const y = 84 + i * 42;
			return (
				draw(MONO, String(i + 1), 650, y + 7, 14, LIME) +
				draw(SEMI, fit(SEMI, t.title, 15, 170), 674, y, 15, CREAM) +
				draw(MONO, fit(MONO, t.artist, 12, 170), 674, y + 17, 12, DIM)
			);
		})
		.join("");

const techs = (languages: Language[]) =>
	languages
		.map(({ name, percent }, i) => {
			const y = 84 + i * 42;
			const label = `${percent} %`;
			return (
				draw(MONO, String(i + 1), 650, y + 7, 14, LIME) +
				draw(SEMI, fit(SEMI, name, 15, 120), 674, y, 15, CREAM) +
				draw(MONO, label, round(846 - measure(MONO, label, 13)), y, 13, LIME) +
				`<rect x="674" y="${y + 11}" width="172" height="4" rx="2" fill="${RAIL}"/><rect x="674" y="${y + 11}" width="${round(1.72 * percent)}" height="4" rx="2" fill="${LIME}"/>`
			);
		})
		.join("");

function panels(list: { heading: string; body: string }[]): { svg: string; css: string } {
	const total = list.length * PANEL_SECONDS;
	const at = (s: number) => `${round((s / total) * 100)}%`;
	const rotates = list.length > 1;
	let svg = `<path d="M622 36V184" stroke="#26262b"/>`;
	list.forEach(({ heading, body }, i) => {
		const cls = `${rotates ? "panel" : ""}${i ? "" : " first"}`;
		// El primero arranca ya visible para que la tarjeta no aparezca a medias.
		const delay = `style="animation-delay:${i ? i * PANEL_SECONDS : -0.5}s"`;
		svg += `<g class="${cls}" ${delay}>${draw(MONO, heading, 650, 52, 13, DIM)}${body}</g>`;
		if (rotates) {
			const box = `x="${846 - (list.length - 1 - i) * 14 - 8}" y="44" width="8" height="4" rx="2"`;
			svg += `<rect ${box} fill="#3a3a40"/><rect class="${cls} tick" ${delay} ${box} fill="${LIME}"/>`;
		}
	});
	const css = rotates
		? `.panel{opacity:0;animation:panel ${total}s ease-in-out infinite}.tick{animation-name:tick}@keyframes panel{0%{opacity:0;transform:translateY(10px)}${at(0.5)},${at(PANEL_SECONDS - 0.1)}{opacity:1;transform:none}${at(PANEL_SECONDS + 0.3)},to{opacity:0;transform:translateY(-8px)}}@keyframes tick{0%{opacity:0}${at(0.5)},${at(PANEL_SECONDS - 0.1)}{opacity:1}${at(PANEL_SECONDS + 0.3)},to{opacity:0}}`
		: "";
	return { svg, css };
}

// ── Tarjeta ──────────────────────────────────────────────────────────────────
const PLACEHOLDER: Track = { title: "Mi Spotify", artist: "pulsa para escuchar", duration: 0, cover: null };

export function renderCard(now: NowPlaying | null, languages: Language[]): string {
	const { playing, position, track, queue, top } = now ?? {
		playing: false,
		position: 0,
		track: PLACEHOLDER,
		queue: [],
		top: [],
	};
	const x = playing ? 286 : 224;
	const next = playing ? queue[0] : undefined;

	// La imagen no puede consultar Spotify otra vez, pero sí sabe cuánto le queda a
	// la canción y cuál viene después: el cambio de disco se programa para ese segundo.
	const left = Math.max(3, track.duration - position);
	const swap = left + 0.7;

	// Con `now` / `next` se cruzan las dos canciones en el instante del cambio.
	const cross = (a: string, b: string | null) =>
		b === null ? a : `<g class="now">${a}</g><g class="next">${b}</g>`;

	const list = [];
	if (queue.length)
		list.push({ heading: "a continuación", body: cross(songs(queue), next ? songs(queue.slice(1)) : null) });
	if (top.length) list.push({ heading: "en bucle este mes", body: songs(top) });
	if (languages.length) list.push({ heading: "lo que más programo", body: techs(languages) });
	const side = panels(list);

	const start = -250 * (1 - Math.min(1, position / track.duration));
	const motion = playing
		? `
.slide{animation:out 1.1s .4s cubic-bezier(.2,.8,.2,1) both${next ? `,in .7s ${round(left)}s cubic-bezier(.6,0,.8,.3) forwards,out 1.1s ${round(swap + 0.6)}s cubic-bezier(.2,.8,.2,1) forwards` : ""}}
.spin{transform-origin:${DISC_X}px 110px;animation:up 1.4s 1.1s ease-in both,spin 3.6s 2.5s linear infinite}
@keyframes out{from{transform:translateX(${HIDDEN}px)}to{transform:none}}
@keyframes in{from{transform:none}to{transform:translateX(${HIDDEN}px)}}
@keyframes up{to{transform:rotate(81deg)}}
@keyframes spin{from{transform:rotate(81deg)}to{transform:rotate(441deg)}}
.bar{animation:bar ${round(left)}s linear both}
@keyframes bar{from{transform:translateX(${round(start)}px)}}
.next{opacity:0}` +
			(next
				? `
.now{animation:bye .3s ${round(swap)}s ease-in forwards}
.next{animation:hi .3s ${round(swap + 0.3)}s ease-out forwards}
.bar2{animation:bar2 ${round(next.duration)}s ${round(left)}s linear both}
@keyframes bye{to{opacity:0}}
@keyframes hi{to{opacity:1}}
@keyframes bar2{from{transform:translateX(-250px)}}`
				: "")
		: "";

	const label = escapeXml(`${track.title}, ${track.artist}`);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="220" viewBox="0 0 880 220" role="img" aria-label="${label}"><title>${label}</title><defs><filter id="duo" color-interpolation-filters="sRGB"><feColorMatrix values=".3 .59 .11 0 0 .3 .59 .11 0 0 .3 .59 .11 0 0 0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues=".03 .3 .62 .95"/><feFuncG type="table" tableValues=".03 .4 .82 1"/><feFuncB type="table" tableValues=".04 .04 .05 .8"/></feComponentTransfer></filter><clipPath id="square"><rect x="28" y="28" width="164" height="164" rx="12"/></clipPath><clipPath id="right"><rect x="186" y="20" width="90" height="180"/></clipPath><clipPath id="bar"><rect x="${x}" y="164" width="250" height="4" rx="2"/></clipPath><linearGradient id="shade"><stop stop-opacity=".7"/><stop offset="1" stop-opacity="0"/></linearGradient></defs><style>${side.css}${motion}@media(prefers-reduced-motion:reduce){*{animation:none!important}.first{opacity:1}}</style><rect x=".5" y=".5" width="879" height="219" rx="20" fill="${INK}" stroke="#303036"/>${playing ? disc() : ""}<g clip-path="url(#square)">${cross(cover(track), next ? cover(next) : null)}</g><rect x="28.5" y="28.5" width="163" height="163" rx="12" fill="none" stroke="${LIME}" stroke-opacity=".4"/>${cross(info(track, x, playing ? "bar" : null), next ? info(next, x, "bar2") : null)}${side.svg}</svg>`;
}
