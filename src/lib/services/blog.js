import { ApiError } from '@/lib/api/errors';
import { articles as articleSeed, BLOG_STATUSES, BLOG_TYPES, blogCategories, blogTags, isNews, publicationFailures } from '@/lib/mock/blog';
import { createCollection } from '@/lib/mock/collection';
import { commerceProducts } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { MOCK_NOW, mockId } from '@/lib/mock/seed';

import { newsletterService } from './marketing';
import { clone, defineService } from './service';

export { BLOG_STATUSES, BLOG_TYPES };
export const FEATURED_SLOTS = 3;

/** Address of an article on the storefront: blogs and news live in their own sections. */
export const articlePath = (article) => `/${isNews(article) ? 'news' : 'blog'}/${article.slug}`;
/** `kind` is 'blog' or 'news'; leave it out for both. */
const ofKind = (kind) => (a) => !kind || isNews(a) === (kind === 'news');

const ACTOR = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();
const fail = (code, message, status = 422) => new ApiError({ code, message, status });

const categories = clone(blogCategories);
const tags = clone(blogTags);
const failures = clone(publicationFailures);

/** Workflow stage: a live article with a draft revision is in both PUBLISHED and the revision's stage. */
const inStage = (a, st) => (st === 'PUBLISHED' ? a.status === 'PUBLISHED' : a.status === st || a.revisionStatus === st);

const articles = createCollection(articleSeed, {
  tabs: Object.fromEntries(BLOG_STATUSES.map((st) => [st, (a) => inStage(a, st)])),
  search: (a) => `${a.title} ${a.slug} ${a.author} ${a.tagIds.map((id) => tags.find((t) => t.id === id)?.name).join(' ')} ${a.productIds.map((id) => commerceProducts.find((p) => p.id === id)?.sku).join(' ')}`,
});

const categoryName = (id) => categories.find((c) => c.id === id)?.name ?? 'Uncategorised';
const articleCount = (categoryId) => articles.items.filter((a) => a.categoryId === categoryId || categories.find((c) => c.id === a.categoryId)?.parentId === categoryId).length;

/** Adds the names the screens show (category, tags, linked products) to an article. */
function enrich(a) {
  return {
    ...a,
    category: a.categoryId ? { id: a.categoryId, name: categoryName(a.categoryId) } : null,
    tags: a.tagIds.map((id) => tags.find((t) => t.id === id)).filter(Boolean),
    products: a.productIds.map((id) => commerceProducts.find((p) => p.id === id)).filter(Boolean).map(({ id, sku, name, imageUrl }) => ({ id, sku, name, imageUrl })),
    selfAuthored: a.author === ACTOR,
    failure: failures.find((f) => f.articleId === a.id) ?? null,
  };
}

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

async function getRaw(id) {
  const a = articles.items.find((x) => x.id === id);
  if (!a) throw fail('NOT_FOUND', 'That article no longer exists.', 404);
  return a;
}

const historyEntry = (a, note) => ({ version: a.version, at: now(), by: ACTOR, note });

const mock = {
  async list(query = {}) {
    const { filters = {}, ...rest } = query;
    const { kind, type, categoryId, author, ...others } = filters;
    const rows = await articles.list({ ...rest, filters: others });
    return rows
      .filter(ofKind(kind))
      .filter((a) => (!type || type === 'ALL' || a.type === type) && (!author || author === 'ALL' || a.author === author))
      .filter((a) => !categoryId || categoryId === 'ALL' || a.categoryId === categoryId || categories.find((c) => c.id === a.categoryId)?.parentId === categoryId)
      .map(enrich);
  },
  async counts(query = {}) {
    const rows = await mock.list({ ...query, tab: 'ALL' });
    const out = { ALL: rows.length };
    for (const st of BLOG_STATUSES) out[st] = rows.filter((a) => inStage(a, st)).length;
    return out;
  },
  async summary(kind) {
    await delay(240);
    const all = articles.items.filter(ofKind(kind));
    const by = (st) => all.filter((a) => inStage(a, st)).length;
    // Published per month, last six months (Europe/London calendar months).
    const end = new Date(MOCK_NOW);
    const cadence = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 5 + i, 1));
      const key = d.toISOString().slice(0, 7);
      return { label: d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }), value: all.filter((a) => a.publishedAt?.startsWith(key)).length };
    });
    return {
      total: all.length,
      published: by('PUBLISHED'),
      draft: by('DRAFT'),
      pending: by('PENDING_APPROVAL'),
      changesRequested: by('CHANGES_REQUESTED'),
      approved: by('APPROVED'),
      scheduled: by('SCHEDULED'),
      archived: by('ARCHIVED'),
      featured: articles.items.filter((a) => a.featured).length, // the homepage slots are shared
      failures: failures.filter((f) => all.some((a) => a.id === f.articleId)).length,
      categories: categories.length,
      activeCategories: categories.filter((c) => c.status === 'ACTIVE').length,
      cadence,
    };
  },
  async get(id) {
    await delay(240);
    return enrich(clone(await getRaw(id)));
  },
  authors: async (kind) => [...new Set(articles.items.filter(ofKind(kind)).map((a) => a.author))].sort(),

  /**
   * Create or update an article. Editing a published article makes a draft revision
   * (version + 1); the storefront keeps the live version until the revision is published.
   * A changed slug on a published article adds a 301 redirect from the old URL.
   */
  async save(input, { submit = false } = {}) {
    await delay(400);
    if (!input.title?.trim()) throw fail('VALIDATION_FAILED', 'Enter a headline.');
    const slug = input.slug?.trim() || slugify(input.title);
    if (articles.items.some((a) => a.slug === slug && a.id !== input.id)) throw fail('SLUG_TAKEN', `Another article already uses the address ${slug}.`, 409);
    const fields = {
      title: input.title.trim(),
      slug,
      type: input.type,
      categoryId: input.type === 'NEWS' ? null : input.categoryId,
      tagIds: input.tagIds ?? [],
      excerpt: input.excerpt ?? '',
      body: input.body ?? '',
      imageAlt: input.imageAlt ?? '',
      productIds: input.productIds ?? [],
      seoTitle: input.seoTitle ?? '',
      seoDescription: input.seoDescription ?? '',
      updatedAt: now(),
    };
    const status = submit ? 'PENDING_APPROVAL' : 'DRAFT';
    if (!input.id) {
      const a = { id: mockId('0503', 900 + articles.items.length), ...fields, author: ACTOR, status, version: 1, liveVersion: null, hasImage: false, featured: false, createdAt: now(), scheduledAt: null, publishedAt: null, reviewNote: '', redirects: [], history: [] };
      a.history = [historyEntry(a, submit ? 'Created and submitted for approval' : 'Initial draft created')];
      return enrich(await articles.create(a));
    }
    const current = await getRaw(input.id);
    const live = current.liveVersion != null && current.status !== 'ARCHIVED';
    const newRevision = live && current.version === current.liveVersion;
    const version = newRevision ? current.version + 1 : current.version;
    const redirects = live && current.slug !== slug ? [...(current.redirects ?? []), { from: current.slug, to: slug }] : current.redirects ?? [];
    const updated = await articles.update(current.id, (a) => ({
      ...fields,
      redirects,
      version,
      // A live article stays PUBLISHED; its revision carries the workflow state.
      status: live ? a.status : status,
      revisionStatus: live ? status : null,
      history: newRevision || submit ? [{ version, at: now(), by: ACTOR, note: submit ? `v${version} submitted for approval` : `v${version} draft revision created` }, ...a.history] : a.history,
    }));
    return enrich(updated);
  },
  async duplicate(id) {
    const a = await getRaw(id);
    return mock.save({ ...a, id: undefined, title: `${a.title} (copy)`, slug: `${a.slug}-copy` });
  },
  /** Restore an earlier version as a new draft revision. */
  async restoreVersion(id, version) {
    const a = await getRaw(id);
    return enrich(
      await articles.update(id, {
        version: a.version + 1,
        revisionStatus: a.liveVersion ? 'DRAFT' : null,
        status: a.liveVersion ? a.status : 'DRAFT',
        history: [{ version: a.version + 1, at: now(), by: ACTOR, note: `Restored from v${version} as a new draft` }, ...a.history],
      }),
    );
  },

  async approve(id, note = '') {
    const a = await getRaw(id);
    if (a.author === ACTOR) throw fail('SELF_APPROVAL', 'You wrote this article. Another editor must approve it.', 403);
    return enrich(await articles.update(id, { status: a.liveVersion && a.status === 'PUBLISHED' ? 'PUBLISHED' : 'APPROVED', revisionStatus: a.revisionStatus ? 'APPROVED' : null, reviewNote: note, history: [historyEntry(a, `Approved${note ? `: ${note}` : ''}`), ...a.history] }));
  },
  async requestChanges(id, note) {
    if (!note?.trim()) throw fail('VALIDATION_FAILED', 'Say what needs changing.');
    const a = await getRaw(id);
    return enrich(await articles.update(id, { status: a.revisionStatus ? a.status : 'CHANGES_REQUESTED', revisionStatus: a.revisionStatus ? 'CHANGES_REQUESTED' : null, reviewNote: note, history: [historyEntry(a, `Changes requested: ${note}`), ...a.history] }));
  },
  /** `at` is an ISO time already converted from Europe/London. */
  async schedule(id, at) {
    const a = await getRaw(id);
    const revision = a.status === 'PUBLISHED';
    const stage = revision ? a.revisionStatus : a.status;
    if (!['APPROVED', 'SCHEDULED'].includes(stage)) throw fail('NOT_APPROVED', 'Only approved articles can be scheduled.');
    if (!at || Date.parse(at) <= MOCK_NOW) throw fail('VALIDATION_FAILED', 'Choose a time in the future.');
    const patch = revision ? { revisionStatus: 'SCHEDULED' } : { status: 'SCHEDULED' };
    return enrich(await articles.update(id, { ...patch, scheduledAt: at, history: [historyEntry(a, `Scheduled for ${at.slice(0, 16).replace('T', ' ')}`), ...a.history] }));
  },
  async publish(id) {
    const a = await getRaw(id);
    const stage = a.status === 'PUBLISHED' ? a.revisionStatus : a.status;
    if (!['APPROVED', 'SCHEDULED'].includes(stage)) throw fail('NOT_APPROVED', 'Approve the article before publishing.');
    const i = failures.findIndex((f) => f.articleId === id);
    if (i !== -1) failures.splice(i, 1);
    // News goes to subscribers by email, once: a later revision is not sent again.
    const emailedTo = isNews(a) && !a.liveVersion ? (await newsletterService.summary()).subscribed : (a.emailedTo ?? null);
    const note = isNews(a) && !a.liveVersion ? `Published to storefront and emailed to ${emailedTo} subscribers` : 'Published to storefront';
    return enrich(await articles.update(id, { status: 'PUBLISHED', revisionStatus: null, liveVersion: a.version, publishedAt: now(), scheduledAt: null, emailedTo, history: [historyEntry(a, note), ...a.history] }));
  },
  retryPublication: (id) => mock.publish(id),
  async moveToDraft(id) {
    const a = await getRaw(id);
    if (a.status === 'PUBLISHED') throw fail('LIVE', 'Unpublish or archive a live article first.');
    return enrich(await articles.update(id, { status: 'DRAFT', scheduledAt: null, history: [historyEntry(a, 'Moved to draft'), ...a.history] }));
  },
  async archive(id) {
    const a = await getRaw(id);
    return enrich(await articles.update(id, { status: 'ARCHIVED', featured: false, scheduledAt: null, history: [historyEntry(a, 'Archived and hidden from the storefront'), ...a.history] }));
  },
  async setFeatured(id, featured) {
    if (featured && articles.items.filter((a) => a.featured).length >= FEATURED_SLOTS) throw fail('SLOTS_FULL', `The homepage has ${FEATURED_SLOTS} featured slots. Remove one first.`);
    const a = await getRaw(id);
    if (featured && a.status !== 'PUBLISHED') throw fail('NOT_LIVE', 'Only published articles can be featured.');
    return enrich(await articles.update(id, { featured }));
  },
  async featured() {
    await delay(200);
    return articles.items.filter((a) => a.featured).map((a) => enrich(clone(a)));
  },
  async failures(kind) {
    await delay(200);
    return failures.map((f) => ({ ...f, article: enrich(clone(articles.items.find((a) => a.id === f.articleId))) })).filter((f) => ofKind(kind)(f.article));
  },
  async calendar(kind) {
    await delay(200);
    return articles.items
      .filter(ofKind(kind))
      .filter((a) => inStage(a, 'SCHEDULED'))
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
      .map((a) => enrich(clone(a)));
  },
  async products(q = '') {
    await delay(160);
    const term = q.toLowerCase();
    return commerceProducts.filter((p) => !term || `${p.sku} ${p.name}`.toLowerCase().includes(term)).slice(0, 8).map(({ id, sku, name, imageUrl }) => ({ id, sku, name, imageUrl }));
  },

  // ------------------------------------------------------------------- categories and tags
  async listCategories({ tab = 'ALL', q = '' } = {}) {
    await delay(240);
    const term = q.toLowerCase();
    return categories
      .filter((c) => (tab === 'ALL' || (tab === 'TOP' ? !c.parentId : tab === 'EMPTY' ? articleCount(c.id) === 0 : c.status === tab)) && (!term || `${c.name} ${c.slug}`.toLowerCase().includes(term)))
      .map((c) => ({ ...c, parent: categories.find((p) => p.id === c.parentId) ?? null, articles: articleCount(c.id) }));
  },
  async categoryCounts({ q = '' } = {}) {
    const out = {};
    for (const tab of ['ALL', 'TOP', 'ACTIVE', 'ARCHIVED', 'EMPTY']) out[tab] = (await mock.listCategories({ tab, q })).length;
    return out;
  },
  async categoryTree() {
    await delay(200);
    return categories.filter((c) => !c.parentId).map((c) => ({ ...c, articles: articleCount(c.id), children: categories.filter((x) => x.parentId === c.id).map((x) => ({ ...x, articles: articleCount(x.id) })) }));
  },
  async categorySummary() {
    await delay(220);
    const used = tags.map((t) => ({ ...t, articles: articles.items.filter((a) => a.tagIds.includes(t.id)).length }));
    return {
      total: categories.length,
      active: categories.filter((c) => c.status === 'ACTIVE').length,
      archived: categories.filter((c) => c.status === 'ARCHIVED').length,
      topLevel: categories.filter((c) => !c.parentId).length,
      nested: categories.filter((c) => c.parentId).length,
      categorised: articles.items.filter((a) => a.categoryId).length,
      uncategorised: articles.items.filter((a) => !a.categoryId && !isNews(a)).length,
      tags: tags.length,
      empty: categories.filter((c) => articleCount(c.id) === 0).length,
      duplicates: mock.duplicateTags(used).length,
    };
  },
  async saveCategory({ id, name, parentId }) {
    await delay(320);
    if (!name?.trim()) throw fail('VALIDATION_FAILED', 'Enter a category name.');
    if (parentId && parentId === id) throw fail('VALIDATION_FAILED', 'A category cannot be its own parent.');
    if (parentId && categories.some((c) => c.parentId === id) && id) throw fail('VALIDATION_FAILED', 'This category has sub-categories, so it must stay top level.');
    if (parentId && categories.find((c) => c.id === parentId)?.parentId) throw fail('VALIDATION_FAILED', 'Categories nest one level deep.');
    if (id) {
      Object.assign(categories.find((c) => c.id === id), { name: name.trim(), slug: slugify(name), parentId: parentId || null });
      return id;
    }
    const c = { id: mockId('0501', 900 + categories.length), name: name.trim(), slug: slugify(name), parentId: parentId || null, status: 'ACTIVE' };
    categories.push(c);
    return c.id;
  },
  async setCategoryStatus(id, status) {
    await delay(280);
    Object.assign(categories.find((c) => c.id === id), { status });
  },
  async deleteCategory(id) {
    await delay(280);
    if (articleCount(id) > 0) throw fail('IN_USE', 'Move or archive its articles first.', 409);
    categories.splice(categories.findIndex((c) => c.id === id), 1);
  },
  async listTags() {
    await delay(220);
    return tags.map((t) => ({ ...t, articles: articles.items.filter((a) => a.tagIds.includes(t.id)).length }));
  },
  /** Tags whose names differ only by spaces, case or punctuation. */
  duplicateTags(list) {
    const norm = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
    const out = [];
    list.forEach((t, i) => list.slice(i + 1).forEach((u) => norm(t.name) === norm(u.name) && out.push(t.articles >= u.articles ? { into: t, from: u } : { into: u, from: t })));
    return out;
  },
  async mergeCandidates() {
    return mock.duplicateTags(await mock.listTags());
  },
  async mergeTags(fromId, intoId) {
    await delay(380);
    articles.items.forEach((a) => {
      if (!a.tagIds.includes(fromId)) return;
      a.tagIds = [...new Set(a.tagIds.map((t) => (t === fromId ? intoId : t)))];
    });
    tags.splice(tags.findIndex((t) => t.id === fromId), 1);
  },
  async addTag(name) {
    await delay(240);
    if (!name?.trim()) throw fail('VALIDATION_FAILED', 'Enter a tag name.');
    const t = { id: mockId('0502', 900 + tags.length), name: name.trim(), slug: slugify(name) };
    tags.push(t);
    return t;
  },
  allCategories: async () => categories.filter((c) => c.status === 'ACTIVE').map((c) => ({ ...c, parent: categories.find((p) => p.id === c.parentId) ?? null })),
  allTags: async () => clone(tags),
};

export const blogService = defineService({ module: 'Blogs and news', phase: 'Phase 8', mock });
