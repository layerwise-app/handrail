import {
  sqliteTable,
  text,
  integer,
  index,
  primaryKey,
  uniqueIndex
} from 'drizzle-orm/sqlite-core';
import type { SearchRecord } from '~/search/records';

// Better Auth tables. After adding an auth plugin, run
// `pnpm run auth:generate --yes`, copy only its new tables and columns from the
// generated `auth-schema.ts` into this section, then delete that file.

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' })
    .notNull()
    .default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  role: text('role'),
  banned: integer('banned', { mode: 'boolean' }).default(false),
  banReason: text('ban_reason'),
  banExpires: integer('ban_expires', { mode: 'timestamp' })
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by')
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', {
    mode: 'timestamp'
  }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', {
    mode: 'timestamp'
  }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(
    () => new Date()
  ),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(
    () => new Date()
  )
});

// Handrail tables. `role` on `user` is `owner` or `writer`; anything else has
// no access to the studio.

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const now = (name: string) =>
  integer(name, { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date());

export const section = sqliteTable('section', {
  id: id(),
  kind: text('kind', { enum: ['help', 'developer'] }).notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  position: integer('position').notNull()
});

/**
 * An article row holds the draft. What readers see is the version that
 * `publishedVersionId` points to, so a draft can't reach a public page.
 */
export const article = sqliteTable(
  'article',
  {
    id: id(),
    sectionId: text('section_id')
      .notNull()
      .references(() => section.id),
    position: integer('position').notNull(),
    ownerId: text('owner_id').references(() => user.id, {
      onDelete: 'set null'
    }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    body: text('body').notNull().default(''),
    /** Goes up with every save; a save names the one it started from. */
    revision: integer('revision').notNull().default(1),
    updatedAt: now('updated_at'),
    updatedBy: text('updated_by'),
    createdAt: now('created_at'),
    /** Whether the draft differs from the published version. */
    isDirty: integer('is_dirty', { mode: 'boolean' }).notNull().default(false),
    publishedVersionId: text('published_version_id'),
    /** Random 128-bit token for the preview link, or null when there is none. */
    previewToken: text('preview_token').unique()
  },
  (table) => [
    index('article_section_idx').on(table.sectionId, table.position),
    index('article_published_idx').on(table.publishedVersionId)
  ]
);

export const version = sqliteTable(
  'version',
  {
    id: id(),
    articleId: text('article_id')
      .notNull()
      .references(() => article.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    /** `published`, or `kept` for a copy saved when 2 people edited at once. */
    kind: text('kind', { enum: ['published', 'kept'] }).notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    body: text('body').notNull(),
    /** Search records of a published version. */
    records: text('records', { mode: 'json' }).$type<SearchRecord[]>(),
    note: text('note').notNull().default(''),
    /** The last time the words changed. A new address alone doesn't count. */
    changedAt: integer('changed_at', { mode: 'timestamp_ms' }),
    createdAt: now('created_at'),
    createdBy: text('created_by')
  },
  (table) => [
    index('version_article_idx').on(table.articleId, table.number),
    index('version_slug_idx').on(table.slug)
  ]
);

/** An old address. It points at an article, not at a path, so chains and loops can't form. */
export const redirect = sqliteTable(
  'redirect',
  {
    slug: text('slug').primaryKey(),
    articleId: text('article_id')
      .notNull()
      .references(() => article.id, { onDelete: 'cascade' }),
    createdAt: now('created_at')
  },
  (table) => [index('redirect_article_idx').on(table.articleId)]
);

export const synonym = sqliteTable('synonym', {
  id: id(),
  terms: text('terms', { mode: 'json' }).$type<string[]>().notNull(),
  createdAt: now('created_at')
});

/** 1 row for each different search, with counts. Nothing about who searched. */
export const search = sqliteTable(
  'search',
  {
    query: text('query').primaryKey(),
    count: integer('count').notNull().default(0),
    /** Results the last time. */
    results: integer('results').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    /** Set when someone in the studio has dealt with it. */
    isHandled: integer('is_handled', { mode: 'boolean' })
      .notNull()
      .default(false),
    firstAt: now('first_at'),
    lastAt: now('last_at')
  },
  (table) => [index('search_last_idx').on(table.lastAt)]
);

export const searchOpen = sqliteTable(
  'search_open',
  {
    query: text('query')
      .notNull()
      .references(() => search.query, { onDelete: 'cascade' }),
    target: text('target').notNull(),
    count: integer('count').notNull().default(0)
  },
  (table) => [primaryKey({ columns: [table.query, table.target] })]
);

/** Answers to "Did this solve it?" and messages from the contact form. */
export const feedback = sqliteTable(
  'feedback',
  {
    id: id(),
    kind: text('kind', { enum: ['answer', 'message'] }).notNull(),
    articleId: text('article_id').references(() => article.id, {
      onDelete: 'set null'
    }),
    isHelpful: integer('is_helpful', { mode: 'boolean' }),
    text: text('text').notNull().default(''),
    name: text('name').notNull().default(''),
    email: text('email').notNull().default(''),
    /** What the reader searched for before writing. */
    query: text('query').notNull().default(''),
    /** A keyed hash. It can't be turned back into an address. */
    visitor: text('visitor').notNull(),
    status: text('status', { enum: ['new', 'open', 'done'] })
      .notNull()
      .default('new'),
    note: text('note').notNull().default(''),
    emailed: integer('emailed', { mode: 'boolean' }).notNull().default(false),
    createdAt: now('created_at')
  },
  (table) => [
    index('feedback_created_idx').on(table.createdAt),
    uniqueIndex('feedback_once_idx').on(
      table.kind,
      table.articleId,
      table.visitor
    )
  ]
);

/** A changelog entry. */
export const change = sqliteTable(
  'change',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    /** Day it's dated, as YYYY-MM-DD. */
    date: text('date').notNull(),
    type: text('type', { enum: ['Added', 'Changed', 'Fixed'] }).notNull(),
    area: text('area').notNull().default(''),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    body: text('body').notNull().default(''),
    status: text('status', { enum: ['draft', 'published'] })
      .notNull()
      .default('draft'),
    revision: integer('revision').notNull().default(1),
    updatedAt: now('updated_at')
  },
  (table) => [index('change_date_idx').on(table.status, table.date)]
);

export const articleView = sqliteTable(
  'article_view',
  {
    articleId: text('article_id')
      .notNull()
      .references(() => article.id, { onDelete: 'cascade' }),
    day: text('day').notNull(),
    count: integer('count').notNull().default(0)
  },
  (table) => [primaryKey({ columns: [table.articleId, table.day] })]
);

/** Who has an article open in the editor right now. */
export const presence = sqliteTable(
  'presence',
  {
    articleId: text('article_id')
      .notNull()
      .references(() => article.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    seenAt: now('seen_at')
  },
  (table) => [primaryKey({ columns: [table.articleId, table.userId] })]
);

/** An uploaded picture. The files are in Storage under `media/id/`. */
export const media = sqliteTable('media', {
  id: id(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  bytes: integer('bytes').notNull(),
  /** Widths saved as separate files. */
  sizes: text('sizes', { mode: 'json' }).$type<number[]>().notNull(),
  createdBy: text('created_by'),
  createdAt: now('created_at')
});

export const invite = sqliteTable('invite', {
  id: id(),
  email: text('email').notNull(),
  role: text('role', { enum: ['owner', 'writer'] }).notNull(),
  /** SHA-256 of the token in the link. */
  tokenHash: text('token_hash').notNull().unique(),
  invitedBy: text('invited_by').notNull(),
  createdAt: now('created_at'),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  usedAt: integer('used_at', { mode: 'timestamp_ms' })
});

/** Counts for rate limits and the daily email limit. Old rows are cleared as new ones come in. */
export const counter = sqliteTable('counter', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull()
});

/** Small values the app keeps for itself: the search index, and whether the sample was added. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull()
});
