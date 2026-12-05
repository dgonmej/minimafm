/** Eventos pasados por página (RAD-36) */
export const PAST_PER_PAGE = 20;

/** Hoy en Canarias (AAAA-MM-DD): lo anterior es pasado */
export const todayInCanary = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Canary' }).format(new Date());
