const { spawn } = require('node:child_process');

const inheritedOptions = process.env.NODE_OPTIONS?.trim();
const env = {
  ...process.env,
  NODE_USE_SYSTEM_CA: '1',
  NODE_OPTIONS: [inheritedOptions, '--use-system-ca'].filter(Boolean).join(' '),
};
const nestCli = require.resolve('@nestjs/cli/bin/nest.js');
const child = spawn(process.execPath, [nestCli, 'start', '--watch'], { stdio: 'inherit', env });

child.on('error', (error) => {
  process.stderr.write(`Could not start Nest CLI (${error.name})\n`);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
