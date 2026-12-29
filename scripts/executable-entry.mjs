import { refuseUnexpected } from '../bin/refusal.js';
import { main } from '../dist/cli.js';
import { version } from '../dist/version.js';

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    refuseUnexpected(error, version);
  });
