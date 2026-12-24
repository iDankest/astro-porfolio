export interface Track {
	title: string;
	artist: string;
	/** Duración en segundos */
	duration: number;
	/** URL https de la portada (o data URI, una vez descargada) */
	cover: string | null;
}

export interface NowPlaying {
	playing: boolean;
	/** Segundos ya reproducidos de `track` */
	position: number;
	track: Track;
	/** Siguientes canciones de la cola (vacío si no suena nada o la cuenta no es Premium) */
	queue: Track[];
	/** Lo más escuchado del último mes */
	top: Track[];
}

export interface Language {
	name: string;
	percent: number;
}
