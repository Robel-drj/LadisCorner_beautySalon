export const environment = {
  production: false,
  /**
   * Same-origin API path. Angular dev-server proxy forwards /api and
   * /uploads to the backend on http://localhost:3000, so one ngrok
   * tunnel to the frontend (4200) carries website + API + pictures.
   */
  apiBaseUrl: '/api',
};
