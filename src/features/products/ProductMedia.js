'use client';

import { ArrowLeft, ArrowRight, ExternalLink, FileText, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { FileDrop } from '@/components/ui/FileDrop';
import { SelectField, TextField } from '@/components/ui/Field';
import { Thumb } from '@/components/ui/Thumb';
import { errorMessage } from '@/lib/api/errors';
import { DOCUMENT_KINDS, MAX_DOCUMENTS, MAX_IMAGES, formatBytes } from '@/lib/catalogue';
import { humanize } from '@/lib/format';
import { duration } from '@/lib/motion';
import { productsService } from '@/lib/services/catalogue';

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40';

/**
 * Uploads each file in turn; the API virus-scans them, so one can fail on its own.
 *
 * `onChange(patch | (product) => patch, versionBump)`: every media change bumps the
 * product's version on the server by one, so the editor counts it up too and its next
 * save still sends the right `expectedVersion`.
 */
async function uploadAll(files, upload, onUploaded, toast) {
  for (const file of files) {
    try {
      onUploaded(await upload(file));
    } catch (error) {
      toast({ title: `${file.name} was not uploaded`, description: errorMessage(error), tone: 'danger', duration: 6000 });
    }
  }
}

/** Images: the first is the main image. Alt text is saved when the field loses focus. */
export function ProductImages({ product, canEdit, onChange }) {
  const { toast, undoable } = useToast();
  const [busy, setBusy] = useState(false);
  const images = product.images;

  async function upload(files) {
    setBusy(true);
    const room = MAX_IMAGES - images.length;
    if (files.length > room) toast({ title: `Only ${room} more images fit`, description: `A product can have ${MAX_IMAGES}.`, tone: 'info' });
    await uploadAll(
      files.slice(0, Math.max(room, 0)),
      (file) => productsService.uploadImage(product.id, file),
      (image) => onChange((p) => ({ images: [...p.images, image] }), 1),
      toast,
    );
    setBusy(false);
  }

  async function move(index, delta) {
    const target = index + delta;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    const ordered = next.map((image, i) => ({ ...image, sortOrder: i }));
    onChange({ images: ordered }, 0);
    try {
      // Only the two swapped images change position.
      await Promise.all(
        [index, target].map((i) => productsService.updateImage(product.id, ordered[i].id, { sortOrder: i })),
      );
      onChange({}, 2);
    } catch (error) {
      onChange({ images }, 0);
      toast({ title: 'Order not saved', description: errorMessage(error), tone: 'danger' });
    }
  }

  async function saveAlt(image, altText) {
    if ((image.altText ?? '') === altText.trim()) return;
    try {
      const saved = await productsService.updateImage(product.id, image.id, { altText: altText.trim() || null });
      onChange((p) => ({ images: p.images.map((i) => (i.id === image.id ? saved : i)) }), 1);
    } catch (error) {
      toast({ title: 'Alt text not saved', description: errorMessage(error), tone: 'danger' });
    }
  }

  function remove(image) {
    const before = images;
    onChange({ images: images.filter((i) => i.id !== image.id) }, 0);
    undoable({
      title: 'Image removed',
      description: image.altText ?? product.name,
      onUndo: () => onChange({ images: before }, 0),
      onCommit: async () => {
        await productsService.deleteImage(product.id, image.id);
        onChange({}, 1);
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {images.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <AnimatePresence initial={false}>
            {images.map((image, index) => (
              <motion.li
                key={image.id}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: duration.base }}
                className="flex gap-3 rounded-md border border-border p-3"
              >
                <Thumb src={image.url} alt={image.altText ?? ''} size="lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-meta text-muted">
                    {index === 0 && <Badge tone="primary">Main image</Badge>}
                    <span>{formatBytes(image.sizeBytes)}</span>
                  </div>
                  <AltText image={image} disabled={!canEdit} onSave={(text) => saveAlt(image, text)} />
                  {canEdit && (
                    <div className="-ml-2 flex">
                      <button type="button" className={iconButton} disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move earlier">
                        <ArrowLeft aria-hidden className="size-4" />
                      </button>
                      <button
                        type="button"
                        className={iconButton}
                        disabled={index === images.length - 1}
                        onClick={() => move(index, 1)}
                        aria-label="Move later"
                      >
                        <ArrowRight aria-hidden className="size-4" />
                      </button>
                      <button type="button" className={`${iconButton} hover:text-danger`} onClick={() => remove(image)} aria-label="Remove image">
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </div>
                  )}
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {images.length === 0 && !canEdit && <p className="text-caption text-muted">No images yet.</p>}
      {canEdit && images.length < MAX_IMAGES && (
        <FileDrop
          compact
          multiple
          busy={busy}
          accept="image/jpeg,image/png,image/webp"
          title="Add images"
          hint={`JPEG, PNG or WebP, up to 5 MB each and ${MAX_IMAGES} per product. Each file is virus-scanned.`}
          onFiles={upload}
        />
      )}
    </div>
  );
}

function AltText({ image, disabled, onSave }) {
  const [text, setText] = useState(image.altText ?? '');
  // Follow the saved value when it changes elsewhere (undo, reload).
  const [lastSaved, setLastSaved] = useState(image.altText);
  if (image.altText !== lastSaved) {
    setLastSaved(image.altText);
    setText(image.altText ?? '');
  }
  return (
    <TextField
      label="Alt text"
      value={text}
      maxLength={250}
      disabled={disabled}
      placeholder="Describe the image for screen readers"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onSave(text)}
      inputClassName="h-10"
    />
  );
}

/** Datasheets, manuals and certificates (PDF). The title comes from the file name. */
export function ProductDocuments({ product, canEdit, onChange }) {
  const { toast, undoable } = useToast();
  const [busy, setBusy] = useState(false);
  const documents = product.documents;

  async function upload(files) {
    setBusy(true);
    await uploadAll(
      files.slice(0, Math.max(MAX_DOCUMENTS - documents.length, 0)),
      (file) => productsService.uploadDocument(product.id, file),
      (document) => onChange((p) => ({ documents: [...p.documents, document] }), 1),
      toast,
    );
    setBusy(false);
  }

  async function save(document, patch) {
    try {
      const saved = await productsService.updateDocument(product.id, document.id, patch);
      onChange((p) => ({ documents: p.documents.map((d) => (d.id === document.id ? saved : d)) }), 1);
    } catch (error) {
      toast({ title: 'Document not saved', description: errorMessage(error), tone: 'danger' });
    }
  }

  function remove(document) {
    const before = documents;
    onChange({ documents: documents.filter((d) => d.id !== document.id) }, 0);
    undoable({
      title: 'Document removed',
      description: document.title,
      onUndo: () => onChange({ documents: before }, 0),
      onCommit: async () => {
        await productsService.deleteDocument(product.id, document.id);
        onChange({}, 1);
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {documents.length > 0 && (
        <ul className="flex flex-col gap-2">
          <AnimatePresence initial={false}>
            {documents.map((document) => (
              <motion.li
                key={document.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: duration.base }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-3 rounded-md border border-border p-3 sm:flex-row sm:items-end">
                  <span className="hidden size-11 shrink-0 place-items-center rounded-md bg-surface-2 text-muted sm:grid">
                    <FileText aria-hidden className="size-5" />
                  </span>
                  <DocumentTitle document={document} disabled={!canEdit} onSave={(title) => save(document, { title })} />
                  <SelectField
                    label="Kind"
                    className="sm:w-40"
                    value={document.kind}
                    disabled={!canEdit}
                    onChange={(e) => save(document, { kind: e.target.value })}
                    options={DOCUMENT_KINDS.map((k) => ({ value: k, label: humanize(k) }))}
                  />
                  <div className="flex items-center gap-1">
                    <a
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={iconButton}
                      aria-label={`Open ${document.fileName} (${formatBytes(document.sizeBytes)})`}
                      title={`${document.fileName} · ${formatBytes(document.sizeBytes)}`}
                    >
                      <ExternalLink aria-hidden className="size-4" />
                    </a>
                    {canEdit && (
                      <button type="button" className={`${iconButton} hover:text-danger`} onClick={() => remove(document)} aria-label={`Remove ${document.title}`}>
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {documents.length === 0 && !canEdit && <p className="text-caption text-muted">No documents yet.</p>}
      {canEdit && documents.length < MAX_DOCUMENTS && (
        <FileDrop
          compact
          multiple
          busy={busy}
          accept="application/pdf"
          title="Add documents"
          hint={`PDF, up to 20 MB each and ${MAX_DOCUMENTS} per product (datasheets, manuals, certificates).`}
          onFiles={upload}
        />
      )}
    </div>
  );
}

function DocumentTitle({ document, disabled, onSave }) {
  const [title, setTitle] = useState(document.title);
  const [lastSaved, setLastSaved] = useState(document.title);
  if (document.title !== lastSaved) {
    setLastSaved(document.title);
    setTitle(document.title);
  }
  return (
    <TextField
      label="Title"
      className="min-w-0 flex-1"
      value={title}
      maxLength={200}
      disabled={disabled}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={() => {
        if (!title.trim()) setTitle(document.title);
        else if (title.trim() !== document.title) onSave(title.trim());
      }}
    />
  );
}
