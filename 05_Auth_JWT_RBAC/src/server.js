import { createApp } from './app.js';
import { config } from './config.js';

try { process.loadEnvFile(); } catch { /* .env is optional */ }

const { app, authService, store } = createApp();

// Create the first admin from environment variables (there is no public way to become admin)
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD && !store.findByEmail(ADMIN_EMAIL)) {
  await authService.register({ email: ADMIN_EMAIL, name: 'Admin', password: ADMIN_PASSWORD }, { role: 'admin' });
  console.log(`Created admin account: ${ADMIN_EMAIL}`);
}

app.listen(config.port, () => console.log(`Auth API running at http://localhost:${config.port}`));
