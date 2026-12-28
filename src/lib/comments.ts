/*
 * What the forms of the comments send to the news page (RAD-85). A comment, without JavaScript: the page passes it
 * on to the API and, if something is wrong, shows the form again with what was written (with JavaScript, the browser
 * sends it straight to /api/news/{id}/comments). And «Denunciar», which always comes this way.
 */
import { API_URL, forgetComments } from './api';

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

/** What is told after reporting a comment: ?denuncia=… in the address */
export const REPORT_NOTICES = {
  recibida: 'Gracias por avisar. Hemos quitado el comentario hasta que lo revisemos.',
  revisada: 'Ya habíamos revisado ese comentario y decidimos mantenerlo. Si crees que nos equivocamos, escríbenos.',
  limite: 'Has denunciado varios comentarios seguidos. Espera unos minutos y vuelve a probar.',
  error: 'No se ha podido enviar la denuncia. Inténtalo de nuevo en un momento.',
};
export type ReportResult = keyof typeof REPORT_NOTICES;

/** Whoever writes, not this server: the API's limits go by IP */
const visitor = (request: Request): Record<string, string> => {
  const forwarded = request.headers.get('x-forwarded-for');
  return forwarded ? { 'x-forwarded-for': forwarded } : {};
};

/** Receives either form: what to add to the address of the news item, or the comment that could not be saved */
export async function receiveForm(request: Request, newsId: string): Promise<{ query: string } | { attempt: CommentAttempt }> {
  const form = await request.formData().catch(() => new FormData());
  const reported = form.get('report');
  if (typeof reported === 'string') return { query: `denuncia=${await reportComment(request, newsId, reported)}#comentarios` };
  const attempt = await sendComment(request, form, newsId);
  return attempt ? { attempt } : { query: 'comentario=enviado#comentar' };
}

async function reportComment(request: Request, newsId: string, id: string): Promise<ReportResult> {
  try {
    const res = await fetch(`${API_URL}/api/news/${encodeURIComponent(newsId)}/comments/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      headers: visitor(request),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 429) return 'limite';
    // 404: someone has withdrawn or deleted it meanwhile, which is what was asked for
    if (!res.ok && res.status !== 404) return 'error';
    forgetComments(newsId);
    return res.ok && ((await res.json()) as { reviewed: boolean }).reviewed ? 'revisada' : 'recibida';
  } catch {
    return 'error';
  }
}

/** Sends the comment; null if it has been received */
async function sendComment(request: Request, form: FormData, newsId: string): Promise<CommentAttempt | null> {
  const read = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  // Forms send line breaks as two characters, which would count twice towards the maximum length
  const values = { name: read('name'), email: read('email').trim(), text: read('text').replace(/\r\n/g, '\n') };
  const start = Number(read('start')) || undefined;
  const attempt = (status: number, error: string, errors: CommentAttempt['errors'] = {}) => ({ status, values, start, errors, error });
  try {
    const res = await fetch(`${API_URL}/api/news/${encodeURIComponent(newsId)}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...visitor(request) },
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
