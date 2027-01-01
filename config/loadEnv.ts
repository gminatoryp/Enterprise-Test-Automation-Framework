import { config } from 'dotenv';

// Import this file first, before anything that reads process.env.
// Real environment variables win over .env, which is how CI supplies its values.
config({ quiet: true });
