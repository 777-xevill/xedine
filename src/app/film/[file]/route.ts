import { parseByteRange } from '@/lib/byte-range';

/** Only the home page's film files, by their versioned names (ADR 0073). */
const FILM = /^xedine-film-r\d+-(?:1080|720)\.mp4$/;

/** Reads a file from public/: through the Worker's asset binding on Cloudflare, by URL elsewhere. */
async function readAsset(path: string, request: Request): Promise<Response> {
  try {
    const { getCloudflareContext } = await import('@opennextjs/cloudflare');
    const { env } = await getCloudflareContext({ async: true });
    const assets = (env as { ASSETS?: { fetch: (u: URL) => Promise<Response> } }).ASSETS;
    if (assets) {
      const found = await assets.fetch(new URL(path, request.url));
      if (found.ok) return found;
    }
  } catch {
    // Not on Cloudflare (next dev / next start): Next serves public/ itself.
  }
  return fetch(new URL(path, request.url));
}

/**
 * The home page's film with byte ranges (ADR 0073). Cloudflare's static assets always answer a range request
 * with the whole file (200, no Accept-Ranges), and iPhone Safari will not play a video served that way. This
 * route answers 206 with just the bytes asked for. The file stays in public/home/, under a versioned name.
 */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!FILM.test(file)) return new Response(null, { status: 404 });

  const asset = await readAsset(`/home/${file}`, request);
  if (!asset.ok) return new Response(null, { status: 404 });
  const bytes = new Uint8Array(await asset.arrayBuffer());
  const size = bytes.byteLength;
  const headers = {
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
  };

  const range = parseByteRange(request.headers.get('range'), size);
  if (range === 'unsatisfiable')
    return new Response(null, {
      status: 416,
      headers: { ...headers, 'Content-Range': `bytes */${size}` },
    });
  if (!range)
    return new Response(bytes, { headers: { ...headers, 'Content-Length': String(size) } });

  // A view into the same bytes, not a copy.
  const part = bytes.subarray(range.start, range.end + 1);
  return new Response(part, {
    status: 206,
    headers: {
      ...headers,
      'Content-Length': String(part.byteLength),
      'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
    },
  });
}
