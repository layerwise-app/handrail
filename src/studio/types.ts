import type { Assets } from '~/server/public';

export type Role = 'owner' | 'writer';
export type Actor = { id: string; name: string; email: string; role: Role };

export type TreeArticle = {
  id: string;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'changed';
  updatedAt: number;
  updatedBy: string;
  views: number;
  yes: number;
  no: number;
  owner: string;
};
export type TreeSection = {
  id: string;
  kind: 'help' | 'developer';
  title: string;
  summary: string;
  articles: TreeArticle[];
};

export type ArticleDraft = {
  title: string;
  summary: string;
  slug: string;
  body: string;
};
export type EditorArticle = ArticleDraft & {
  id: string;
  revision: number;
  updatedAt: number;
  updatedBy: string;
  sectionId: string;
  kind: 'help' | 'developer';
  sectionTitle: string;
  ownerId: string;
  isDirty: boolean;
  /** Address readers use now, or null while it's a draft. */
  liveSlug: string | null;
  previewToken: string | null;
};
export type EditorData = {
  article: EditorArticle;
  /** Every drawing, and the uploads this text uses. */
  assets: Assets;
  people: { id: string; name: string }[];
  /** Published addresses, for the link picker and the checks. */
  links: { path: string; title: string; isPublished: boolean }[];
};

export type SaveResult =
  | { type: 'saved'; revision: number; slug: string; updatedAt: number; isDirty: boolean }
  | {
      type: 'conflict';
      theirs: ArticleDraft & {
        revision: number;
        updatedAt: number;
        updatedBy: string;
      };
      /** Your words, kept as a version so they can't be lost. */
      keptId: string;
    };

export type Problem = {
  kind: 'broken' | 'unpublished' | 'alt' | 'empty';
  message: string;
  detail: string;
};

export type VersionItem = {
  id: string;
  number: number;
  kind: 'published' | 'kept';
  title: string;
  note: string;
  createdAt: number;
  createdBy: string;
  isLive: boolean;
};

export type Gap = {
  /** The words people typed, most common first. */
  queries: { query: string; count: number }[];
  label: string;
  count: number;
  reason: 'nothing' | 'ignored';
  lastAt: number;
};

export type FeedbackItem = {
  id: string;
  kind: 'answer' | 'message';
  isHelpful: boolean | null;
  text: string;
  name: string;
  email: string;
  query: string;
  status: 'new' | 'open' | 'done';
  note: string;
  createdAt: number;
  article: { title: string; path: string } | null;
};

export type SynonymGroup = { id: string; terms: string[] };

export type ChangeDraft = {
  title: string;
  summary: string;
  slug: string;
  date: string;
  type: 'Added' | 'Changed' | 'Fixed';
  area: string;
  body: string;
};
export type ChangeRow = ChangeDraft & {
  id: string;
  status: 'draft' | 'published';
  revision: number;
  updatedAt: number;
};

export type Person = { id: string; name: string; email: string; role: Role; joinedAt: number };
export type InviteItem = {
  id: string;
  email: string;
  role: Role;
  expiresAt: number;
  isExpired: boolean;
};

export type ImportPlan = {
  file: string;
  title: string;
  slug: string;
  section: string;
  action: 'new' | 'change' | 'same' | 'problem';
  message: string;
  before: string;
  after: string;
};

export type Overview = {
  me: { name: string; email: string; role: Role };
  counts: { gaps: number; feedback: number };
};
