const fs = require('node:fs');
const {randomBytes} = require('node:crypto');
for (const path of ['/database/password','/keys/access','/keys/refresh']) {
  if (!fs.existsSync(path)) {
    fs.writeFileSync(path, randomBytes(32).toString('hex'), {flag:'wx', mode:0o444});
  }
  if (!/^[0-9a-f]{64}$/.test(fs.readFileSync(path,'utf8'))) throw Error('Invalid secret file: '+path);
}
