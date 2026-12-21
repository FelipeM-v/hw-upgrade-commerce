const {spawnSync} = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath,['--test','--test-concurrency=1',path.join(__dirname,'http.mysql.cjs'),path.join(__dirname,'auth.mysql.cjs'),path.join(__dirname,'autorizacion.mysql.cjs')],{stdio:'inherit',env:{...process.env,NODE_ENV:'test'}});
if(result.error) throw result.error;
process.exitCode=result.status ?? 1;
