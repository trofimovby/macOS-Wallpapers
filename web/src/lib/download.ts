export type ProgressHandler = (loaded: number, total: number | null) => void;

/**
 * Download a cross-origin file with its original name and bytes.
 *
 * The `download` attribute is ignored for cross-origin URLs, so the file is
 * fetched (raw.githubusercontent.com sends `Access-Control-Allow-Origin: *`),
 * turned into a Blob and saved through a temporary object URL. If anything
 * fails, the browser simply navigates to the file as a fallback.
 */
export async function downloadFile(
  url: string,
  filename: string,
  onProgress?: ProgressHandler,
  signal?: AbortSignal,
): Promise<'saved' | 'fallback'> {
  try {
    const init: RequestInit = { mode: 'cors' };
    if (signal) init.signal = signal;
    const response = await fetch(url, init);
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const header = response.headers.get('content-length');
    const total = header ? Number(header) : null;
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.(loaded, total);
    }
    const blob = new Blob(chunks, {
      type: response.headers.get('content-type') ?? 'application/octet-stream',
    });
    saveBlob(blob, filename);
    return 'saved';
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    window.open(url, '_blank', 'noopener');
    return 'fallback';
  }
}

export function saveBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
