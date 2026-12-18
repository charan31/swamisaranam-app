// The tests erase every table. Refuse to run unless the database is clearly a test database.
const url = process.env.TEST_DATABASE_URL;
if (!url || !/test/i.test(new URL(url).pathname)) {
  throw new Error('Set TEST_DATABASE_URL to a database whose name contains "test". The tests erase it.');
}
process.env.DATABASE_URL = url;
process.env.THROTTLE_OFF = 'true';
process.env.NODE_ENV = 'test';
process.env.OTP_MODE = 'dev';
