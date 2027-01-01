import '../config/loadEnv';
import { environments, type EnvironmentSettings } from '../config/environments';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Copy .env.example to .env, or set it in CI.`);
  }
  return value;
}

function selectEnvironment(): EnvironmentSettings {
  const name = process.env.TEST_ENV ?? 'local';
  if (!Object.hasOwn(environments, name)) {
    const known = Object.keys(environments).join(', ');
    throw new Error(`TEST_ENV is "${name}", but the known environments are: ${known}`);
  }
  const settings = environments[name as keyof typeof environments];
  if (!settings.baseUrl) throw new Error(`The "${name}" environment has no base URL configured`);
  return settings;
}

export const environment = {
  ...selectEnvironment(),
  admin: { username: required('ADMIN_USERNAME'), password: required('ADMIN_PASSWORD') },
};
