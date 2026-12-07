export interface AnimeItem {
  id: string;
  type: string;
  title: string;
  image: string;
  season?: string;
  episodes?: string;
  rank?: number;
  year?: string;
}
export type SearchItem = AnimeItem;
export interface HomeData {
  newestDrops: AnimeItem[];
  newAnimeArrivals: AnimeItem[];
  cartoonSeries: AnimeItem[];
  animeMovies: AnimeItem[];
  cartoonFilms: AnimeItem[];
  mostWatchedShows: AnimeItem[];
  mostWatchedFilms: AnimeItem[];
}
export interface Episode {
  id: string;
  season: string;
  episode: string;
  title: string;
  image: string;
}
export interface Details {
  id: string;
  type: string;
  postId: string;
  title: string;
  image: string;
  background: string;
  description: string;
  genres: string[];
  languages: string[];
  duration: string;
  year: string;
  rating: string;
  recommended: AnimeItem[];
  seasonsList?: number[];
  seasonLabels?: Record<number, string>;
  episodes?: string;
  episodesList?: Episode[];
}
export interface Server {
  server: number;
  name: string;
  url: string;
}
export interface TypePage {
  currentPage: number;
  totalPages: number;
  items: AnimeItem[];
}
