/** The time zone of the test browser. Export dates are the user's own, so expectations use the same one. */
export const TIME_ZONE = 'America/Los_Angeles';
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
