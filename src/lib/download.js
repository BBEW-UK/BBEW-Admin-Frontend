/**
 * Saves a Blob as a file. Call from an event handler (it touches the DOM).
 * @param {Blob} blob
 * @param {string} fileName
 */
export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the URL.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Builds a CSV file (RFC 4180 quoting, UTF-8 with BOM so Excel reads £ correctly) and
 * saves it. Call from an event handler.
 * @param {string} fileName
 * @param {any[]} rows
 * @param {Array<{ label: string, value: (row: any) => unknown }>} columns
 */
export function saveCsv(fileName, rows, columns) {
  const quote = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [columns.map((c) => quote(c.label)).join(','), ...rows.map((row) => columns.map((c) => quote(c.value(row))).join(','))];
  saveBlob(new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }), fileName);
}
