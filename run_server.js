// Helper to run server with robust diagnostics
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err && err.stack || err);
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
  process.exit(1);
});
process.on('exit', (code) => {
  console.error('Process exit event, code =', code);
});

console.error('Launching server with diagnostic wrapper...');
require('./server.js');
