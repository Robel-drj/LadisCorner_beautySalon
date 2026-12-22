import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login', standalone: true, imports: [FormsModule],
  template: `
    <section class="block wrap narrow">
      <form class="card" (ngSubmit)="submit()">
        <p class="eyebrow">Owner only</p><h1>Owner login</h1>
        <label for="u">Username</label>
        <input id="u" name="u" [(ngModel)]="username" autocomplete="username" required>
        <label for="p">Password</label>
        <input id="p" name="p" type="password" [(ngModel)]="password"
               autocomplete="current-password" required>
        @if (error()) { <p class="error">{{ error() }}</p> }
        <p style="margin-top:20px">
          <button class="btn" type="submit" [disabled]="busy()">
            {{ busy() ? 'Checking…' : 'Log in to dashboard' }}</button></p>
        <p class="muted">Demo login while the backend is offline: <strong>owner / owner123</strong></p>
      </form>
    </section>`,
  styles: [`.narrow { max-width: 480px; margin-inline:auto; } @media(max-width:767px){.narrow{padding:20px}.narrow .btn{width:100%}} .error { color: #b3261e; font-weight: 600; }`],
})
export class LoginComponent {
  username = ''; password = '';
  busy = signal(false); error = signal('');
  constructor(private auth: AuthService, private router: Router) {}
  async submit(): Promise<void> {
    this.busy.set(true); this.error.set('');
    const ok = await this.auth.login(this.username, this.password);
    this.busy.set(false);
    if (ok) void this.router.navigate(['/owner/bookings']);
    else this.error.set('Wrong username or password. Please try again.');
  }
}
