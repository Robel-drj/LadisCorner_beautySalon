import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly loggedIn = signal(false);
  constructor(private http: HttpClient) {
    // Clear any legacy offline token; only a backend JWT logs the owner in.
    if (localStorage.getItem('lulit-token') === 'demo-token') {
      localStorage.removeItem('lulit-token');
    }
    this.loggedIn.set(!!localStorage.getItem('lulit-token'));
  }

  async login(username: string, password: string): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ token: string }>(`${environment.apiBaseUrl}/auth/login`, { username, password }));
      if (res?.token) { localStorage.setItem('lulit-token', res.token); this.loggedIn.set(true); return true; }
      return false;
    } catch {
      return false;
    }
  }
  logout(): void { localStorage.removeItem('lulit-token'); this.loggedIn.set(false); }
}

export const ownerGuard: CanActivateFn = () => {
  const auth = inject(AuthService); const router = inject(Router);
  return auth.loggedIn() ? true : router.createUrlTree(['/owner/login']);
};
