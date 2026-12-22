/** Past events per page (RAD-36) */
export const PAST_PER_PAGE = 20;

/** Today in the Canary Islands (YYYY-MM-DD): anything earlier is past */
export const todayInCanary = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Canary' }).format(new Date());
