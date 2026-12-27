export type Category =
  | 'Lifestyle' | 'Motivation' | 'Business' | 'Technology' | 'Travel'
  | 'Sports' | 'Culture' | 'Education' | 'Photography' | 'Personal development';

export type Motif = 'orbit' | 'peaks' | 'waves' | 'bars' | 'rings' | 'stripes' | 'grid' | 'lens';

export interface FeedItem {
  id: string;
  title: string;
  cat: Category;
  kind: 'i' | 'a' | 'v';
  source: string;
  ratio: number;
  color?: string;  // main colour of a photo: shown while it loads
  look?: string;   // the art direction it came from: two of the same are not shown side by side
  seed: string;
  motif: Motif;
  dur: string;
  img?: string | null;
  url?: string;
  /** Unsplash download-tracking link (photos only). */
  dl?: string;
  summary?: string;
  date?: string;
  /** Wikipedia subjects: a fact, a place or culture, an idea. */
  format?: 'know' | 'place' | 'idea';
  /** Page naming the author and licence of the picture. */
  imgPage?: string;
  /** "Why it matters" of a World in 5 story (written by AI). */
  why?: string;
  /** Photo published by a member (not a news article). */
  community?: boolean;
  authorId?: string;
}

export interface Cover { seed?: string; motif?: Motif; img?: string }

export interface Board {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  visibility: 'public' | 'private';
  collaborative: boolean;
  /** Friends invited by the owner (they can add and remove items). */
  collaborators?: string[];
  cover: Cover;
  pinCount: number;
  savedSrc: string[];
  createdAt: number;
}

export interface Pin {
  id: string;
  src: string | null;
  title: string;
  type: 'image' | 'link' | 'article' | 'video' | 'note' | 'list';
  /** Checklist items (type 'list'). */
  items?: { t: string; d: boolean }[];
  url: string;
  note: string;
  img: string | null;
  seed: string;
  motif: Motif;
  ratio: number;
  source: string;
  createdAt: number;
}

export interface Reminder { id: string; text: string; when: string; done: boolean; /** YYYY-MM-DD */ due?: string }
export interface Note { id: string; text: string; at: number }

export interface UserDoc {
  uid: string;
  name: string;
  username: string;
  bio: string;
  interests: Category[];
  city: string;
  hue: number;
  photo: string | null;
  private: boolean;
  hideLastSeen: boolean;
  /** Language of the app on the last device used, so the server writes its notifications in it. */
  lang?: string;
  liked: string[];
  bookmarks: string[];
  hidden: string[];
  catAdj: Record<string, number>;
  reminders: Reminder[];
  notes: Note[];
  friends: string[];
  blocked: string[];
  /** Publishers or photographers the person does not want to see in the Feed. Private. */
  hiddenSources: string[];
  /** Boards the person starred. Private. */
  favBoards: string[];
  createdAt: number;
}

/** A person shown in Social: a real Firestore user. */
export interface Person {
  id: string;
  name: string;
  username: string;
  bio: string;
  interests: Category[];
  hue: number;
  photo: string | null;
}
