import { config } from 'dotenv';
import { createApp } from './createApp';
import { seed } from './seed';
import { Store } from './store';

config({ quiet: true });

const { ADMIN_USERNAME: username, ADMIN_PASSWORD: password, PORT = '4300' } = process.env;
if (!username || !password) {
  console.error('ADMIN_USERNAME and ADMIN_PASSWORD must be set. Copy .env.example to .env first.');
  process.exit(1);
}

const store = new Store();
seed(store, { username, password });

// Bound to loopback on purpose: this demo app must not be reachable from the network.
createApp(store).listen(Number(PORT), '127.0.0.1', (error) => {
  if (error) throw error;
  console.log(`Roster demo app: http://127.0.0.1:${PORT}`);
});
