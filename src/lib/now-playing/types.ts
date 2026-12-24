export interface Track {
	title: string;
	artist: string;
	/** URL https de la portada (o data URI, una vez descargada) */
	cover: string | null;
}

export interface NowPlaying {
	playing: boolean;
	/** Lo que suena ahora o, si no suena nada, lo último escuchado */
	track: Track;
	/** Canciones anteriores a `track`, sin repetir, de más a menos reciente */
	recent: Track[];
	/** Lo más escuchado del último mes */
	top: Track[];
}

export interface Language {
	name: string;
	percent: number;
}
