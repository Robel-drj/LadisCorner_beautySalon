const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

export const environment = {
  production: false,
  /** Same computer on desktop or phone: API follows the page hostname. */
  apiBaseUrl: `http://${host}:3000/api`,
};
