/*
 * Sending a comment from the server (RAD-85): what the form does without JavaScript. The page receives the
 * form, passes it on to the API and, if something is wrong, shows it again with what was written. With
 * JavaScript, the browser sends it straight to /api/news/{id}/comments.
 */
import { API_URL } from './api';

export type CommentField = 'name' | 'email' | 'text';
export type CommentAttempt = {
  status: number;
  values: Record<CommentField, string>;
  /** When the form was first opened: a new time would make a quick second attempt look like spam */
  start?: number;
  errors: Partial<Record<CommentField, string>>;
  /** Error that belongs to no field */
  error: string;
};

/** Messages for what the API answers, the same with and without JavaScript */
export const COMMENT_ERRORS = {
  limit: 'Has enviado varios comentarios seguidos. Espera unos minutos y vuelve a probar.',
  failed: 'No se ha podido enviar el comentario. Inténtalo de nuevo en un momento.',
  offline: 'No hay conexión. Revísala y vuelve a enviarlo.',
};

/** Sends the form; null if it has been received */
export async function sendComment(request: Request, newsId: string): Promise<CommentAttempt | null> {
  const form = await request.formData().catch(() => new FormData());
  const read = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  // Forms send line breaks as two characters, which would count twice towards the maximum length
  const values = { name: read('name'), email: read('email').trim(), text: read('text').replace(/\r\n/g, '\n') };
  const start = Number(read('start')) || undefined;
  const attempt = (status: number, error: string, errors: CommentAttempt['errors'] = {}) => ({ status, values, start, errors, error });
  // Whoever writes, not this server: the API's limit of attempts goes by IP
  const forwarded = request.headers.get('x-forwarded-for');
  try {
    const res = await fetch(`${API_URL}/api/news/${encodeURIComponent(newsId)}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(forwarded && { 'x-forwarded-for': forwarded }) },
      body: JSON.stringify({ ...values, web: read('web'), start }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return null;
    if (res.status === 429) return attempt(429, COMMENT_ERRORS.limit);
    if (res.status >= 500) return attempt(500, COMMENT_ERRORS.failed);
    const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: CommentAttempt['errors'] };
    const fields = data.fields ?? {};
    return attempt(res.status, Object.keys(fields).length ? '' : (data.error ?? COMMENT_ERRORS.failed), fields);
  } catch {
    return attempt(500, COMMENT_ERRORS.failed);
  }
}
