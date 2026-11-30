const SESSION_KEY = 'monogram.demo.session';

export type DemoUser = {
  id: string;
  phone: string;
  isAdmin: boolean;
};

export type StoredDemoSession = {
  sessionToken: string;
  user: DemoUser;
};

export function readStoredDemoSession(): StoredDemoSession | null {
  try {
    const value = localStorage.getItem(SESSION_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<StoredDemoSession>;
    if (
      typeof parsed.sessionToken !== 'string' ||
      typeof parsed.user?.id !== 'string' ||
      typeof parsed.user?.phone !== 'string'
    ) return null;
    return {
      sessionToken: parsed.sessionToken,
      user: { ...parsed.user, isAdmin: parsed.user.isAdmin === true },
    };
  } catch {
    return null;
  }
}

export function storeDemoSession(session: StoredDemoSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearDemoSession() {
  localStorage.removeItem(SESSION_KEY);
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  authenticated = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authenticated) {
    const session = readStoredDemoSession();
    if (session) headers.set('Authorization', `Bearer ${session.sessionToken}`);
  }

  const response = await fetch(path, { ...options, headers });
  const payload = await response.json().catch(() => null) as { error?: unknown } | null;
  if (!response.ok) {
    const message = typeof payload?.error === 'string'
      ? payload.error
      : response.status === 401 ? 'Сессия завершена. Войдите снова.' : 'Не удалось выполнить запрос.';
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export function apiBlobRequest(
  path: string,
  signal?: AbortSignal,
  onProgress?: (progress: number | null) => void,
): Promise<Blob> {
  const session = readStoredDemoSession();

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const cleanup = () => signal?.removeEventListener('abort', abort);
    const abort = () => request.abort();
    request.open('GET', path);
    request.responseType = 'blob';
    if (session) request.setRequestHeader('Authorization', `Bearer ${session.sessionToken}`);
    request.onprogress = event => onProgress?.(
      event.lengthComputable && event.total > 0 ? event.loaded / event.total : null,
    );
    request.onload = () => {
      cleanup();
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(1);
        resolve(request.response as Blob);
        return;
      }
      const payload = request.response instanceof Blob
        ? request.response.text().then(text => {
          try { return JSON.parse(text) as { error?: unknown }; } catch { return null; }
        })
        : Promise.resolve(null);
      void payload.then(body => {
        const message = typeof body?.error === 'string'
          ? body.error
          : request.status === 401 ? 'Сессия завершена. Войдите снова.' : 'Не удалось загрузить изображение.';
        reject(new ApiError(message, request.status));
      });
    };
    request.onerror = () => {
      cleanup();
      reject(new ApiError('Не удалось подключиться. Проверьте интернет и попробуйте снова.', 0));
    };
    request.onabort = () => {
      cleanup();
      reject(new DOMException('Загрузка отменена.', 'AbortError'));
    };
    if (signal?.aborted) {
      cleanup();
      reject(new DOMException('Загрузка отменена.', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
    request.send();
  });
}
