export interface Track {
	title: string;
	artist: string;
	/** Portada como data URI */
	cover: string | null;
}

export interface NowPlaying {
	/** Si es false, `track` es una canción escuchada hace poco */
	playing: boolean;
	track: Track;
	/** Segundos reproducidos y restantes (0 si no suena nada) */
	elapsed: number;
	left: number;
}

export interface Language {
	name: string;
	percent: number;
}
