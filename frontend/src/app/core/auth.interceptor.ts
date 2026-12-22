import { HttpInterceptorFn } from '@angular/common/http';

/** Attaches the owner token (from login) to API requests when present. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('lulit-token');
  return next(token && token !== 'demo-token'
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req);
};
