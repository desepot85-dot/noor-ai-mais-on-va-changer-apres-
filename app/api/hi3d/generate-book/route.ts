import { NextResponse } from 'next/server';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isSafeExternalGlbUrl } from '@/lib/floating-library-logic';

export const runtime = 'nodejs';

const HI3D_BASE_URL = 'https://api.hitem3d.ai';
const CACHE_FILENAME = 'base-white-book.glb';
const MAX_GLB_BYTES = 25 * 1024 * 1024; // 25 MB safety limit
const GLB_MAGIC_LE = 0x46546c67; // ASCII "glTF"
const FETCH_TIMEOUT_MS = 12_000;
const MAX_POLL_ATTEMPTS = 8;
const POLL_DELAY_MS = 2_500;

const BOOK_PROMPT =
  'A single minimalist closed hardcover book, pure matte white color, completely blank cover with no text, no symbols, no decorations, clean beveled edges, subtle raised horizontal spine ribs, recessed white paper page block, game-ready low-poly clean topology, centered pivot, neutral studio PBR';

function resolveSafeCachePath(): { modelsDir: string; filePath: string } {
  const modelsDir = path.resolve(process.cwd(), 'public', 'models');
  const filePath = path.resolve(modelsDir, CACHE_FILENAME);
  if (!filePath.startsWith(modelsDir + path.sep)) {
    throw new Error('Invalid cache path resolution');
  }
  return { modelsDir, filePath };
}

async function hasValidCachedGlb(filePath: string): Promise<boolean> {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size < 12 || info.size > MAX_GLB_BYTES) {
      return false;
    }
    const buf = await readFile(filePath);
    return buf.length >= 4 && buf.readUInt32LE(0) === GLB_MAGIC_LE;
  } catch {
    return false;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

function extractGlbUrlFromTaskPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const candidates: unknown[] = [
    record.url,
    record.model_url,
    record.glb_url,
    record.download_url,
  ];

  const data = record.data;
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    candidates.push(d.url, d.model_url, d.glb_url, d.download_url);
    if (d.result && typeof d.result === 'object') {
      const r = d.result as Record<string, unknown>;
      candidates.push(r.url, r.model_url, r.glb_url, r.download_url);
    }
  }

  for (const item of candidates) {
    if (typeof item === 'string' && isSafeExternalGlbUrl(item)) {
      return item;
    }
  }
  return null;
}

function extractTaskState(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return 'unknown';
  const record = payload as Record<string, unknown>;
  const data =
    record.data && typeof record.data === 'object'
      ? (record.data as Record<string, unknown>)
      : record;
  const raw = data.state ?? data.status ?? record.status;
  return typeof raw === 'string' ? raw.toLowerCase() : 'unknown';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * GET /api/hi3d/generate-book
 * Checks whether the base matte-white book .GLB is already cached locally
 * without consuming Hi3D credits or leaking environment secrets.
 */
export async function GET() {
  const { filePath } = resolveSafeCachePath();
  const cached = await hasValidCachedGlb(filePath);
  const configured = Boolean(
    process.env.HI3D_ACCESS_KEY?.trim() && process.env.HI3D_SECRET_KEY?.trim()
  );

  if (cached) {
    return NextResponse.json({
      status: 'ready',
      modelUrl: `/models/${CACHE_FILENAME}`,
      source: 'cache',
      configured,
    });
  }

  return NextResponse.json({
    status: 'procedural',
    modelUrl: null,
    source: 'procedural',
    configured,
  });
}

/**
 * POST /api/hi3d/generate-book
 * 1. Returns cached `/models/base-white-book.glb` immediately if present on disk.
 * 2. Otherwise, if HI3D_ACCESS_KEY & HI3D_SECRET_KEY are set in server env,
 *    authenticates with Hi3D, generates ONE blank matte-white closed hardcover
 *    book (.glb), validates & caches it locally, and returns its local URL.
 * 3. If credentials are absent or Hi3D is temporarily unavailable/pending,
 *    gracefully returns `{ status: 'procedural', modelUrl: null }` so the 3D
 *    InstancedMesh scene renders immediately at 60 FPS with zero errors.
 */
export async function POST() {
  try {
    const { modelsDir, filePath } = resolveSafeCachePath();

    // 1. Strict cache hit: never spend Hi3D credits twice
    if (await hasValidCachedGlb(filePath)) {
      return NextResponse.json({
        status: 'ready',
        modelUrl: `/models/${CACHE_FILENAME}`,
        source: 'cache',
      });
    }

    const accessKey = process.env.HI3D_ACCESS_KEY?.trim();
    const secretKey = process.env.HI3D_SECRET_KEY?.trim();

    if (!accessKey || !secretKey) {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Hi3D credentials not configured; using procedural hardcover geometry.',
      });
    }

    // 2. Obtain bearer access token from Hi3D via HTTP Basic Auth
    const basicToken = Buffer.from(`${accessKey}:${secretKey}`, 'utf8').toString('base64');
    const authRes = await fetchWithTimeout(`${HI3D_BASE_URL}/open-api/v1/auth/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    if (!authRes.ok) {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Hi3D authentication unavailable; using procedural hardcover geometry.',
      });
    }

    const authJson = (await authRes.json()) as {
      data?: { accessToken?: string; token?: string };
      accessToken?: string;
    };
    const bearerToken =
      authJson?.data?.accessToken ?? authJson?.data?.token ?? authJson?.accessToken;

    if (!bearerToken || typeof bearerToken !== 'string') {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Hi3D token response incomplete; using procedural hardcover geometry.',
      });
    }

    // 3. Submit a single base-book 3D generation task
    const submitRes = await fetchWithTimeout(`${HI3D_BASE_URL}/open-api/v1/submit-task`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: BOOK_PROMPT,
        export_format: 'glb',
        format: 'glb',
        enable_pbr: true,
        resolution: '512',
      }),
    });

    if (!submitRes.ok) {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Hi3D task submission unavailable; using procedural hardcover geometry.',
      });
    }

    const submitJson = (await submitRes.json()) as {
      data?: { task_id?: string; taskId?: string };
      task_id?: string;
      taskId?: string;
    };
    const taskId =
      submitJson?.data?.task_id ??
      submitJson?.data?.taskId ??
      submitJson?.task_id ??
      submitJson?.taskId;

    if (!taskId || typeof taskId !== 'string') {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Hi3D task ID missing; using procedural hardcover geometry.',
      });
    }

    // 4. Bounded poll for task completion
    let remoteGlbUrl: string | null = null;
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      await sleep(POLL_DELAY_MS);
      const pollRes = await fetchWithTimeout(
        `${HI3D_BASE_URL}/open-api/v1/query-task?task_id=${encodeURIComponent(taskId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        }
      );

      if (!pollRes.ok) break;
      const pollJson = (await pollRes.json()) as unknown;
      const state = extractTaskState(pollJson);
      const maybeUrl = extractGlbUrlFromTaskPayload(pollJson);

      if (maybeUrl) {
        remoteGlbUrl = maybeUrl;
        break;
      }

      if (state === 'failed' || state === 'error' || state === 'cancelled') {
        break;
      }
    }

    if (!remoteGlbUrl || !isSafeExternalGlbUrl(remoteGlbUrl)) {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Hi3D generation pending or unavailable; using procedural hardcover geometry.',
      });
    }

    // 5. Download & validate GLB binary header + size limit before saving to public/models
    const modelRes = await fetchWithTimeout(remoteGlbUrl, { method: 'GET' }, 18_000);
    if (!modelRes.ok) {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Could not download Hi3D model; using procedural hardcover geometry.',
      });
    }

    const arrayBuf = await modelRes.arrayBuffer();
    const binary = Buffer.from(arrayBuf);
    if (
      binary.length < 12 ||
      binary.length > MAX_GLB_BYTES ||
      binary.readUInt32LE(0) !== GLB_MAGIC_LE
    ) {
      return NextResponse.json({
        status: 'procedural',
        modelUrl: null,
        source: 'procedural',
        message: 'Invalid GLB payload received; using procedural hardcover geometry.',
      });
    }

    await mkdir(modelsDir, { recursive: true });
    await writeFile(filePath, binary);

    return NextResponse.json({
      status: 'ready',
      modelUrl: `/models/${CACHE_FILENAME}`,
      source: 'hi3d',
    });
  } catch {
    return NextResponse.json({
      status: 'procedural',
      modelUrl: null,
      source: 'procedural',
      message: 'Fallback to procedural matte-white hardcover book geometry.',
    });
  }
}
