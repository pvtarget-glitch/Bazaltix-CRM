const read = path => require('node:fs').readFileSync(path,'utf8').trim();
process.env.DATABASE_URL = 'postgresql://crm:'+read('/database/password')+'@db:5432/crm';
process.env.JWT_SECRET = read('/keys/access');
process.env.JWT_REFRESH_SECRET = read('/keys/refresh');
require('../apps/api/dist/main.js');
