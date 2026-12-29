#!/usr/bin/env bash
# Run from a checkout on a machine with Docker Compose v2 and Python 3.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="crm-smoke-$(python3 -c 'import secrets; print(secrets.token_hex(10))')"
export COMPOSE_FILE="$PWD/compose.yaml" CRM_PORT=0 ALLOW_REGISTRATION=first COOKIE_SECURE=false
tmp=$(mktemp -d)
cleanup() {
  rm -rf -- "$tmp"
  docker compose -p "$COMPOSE_PROJECT_NAME" -f "$COMPOSE_FILE" down -v --rmi local
}
trap cleanup EXIT
echo "Temporary project $COMPOSE_PROJECT_NAME"
docker compose up -d --build
# Use internal networking so no credentials are sent to a pre-existing host service.
docker compose exec -T api node <<'JS'
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
async function check() {
  const request = async (path, body) => {
    const res = await fetch('http://web/api/'+path, {
      method: body ? 'POST' : 'GET',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
    })
    assert.ok(res.ok, path+' HTTP '+res.status)
    return res.json()
  }
  let health
  for(let i=0;i<30;i++) {
    try { health=await request('health'); break }
    catch { await new Promise(resolve=>setTimeout(resolve,1000)) }
  }
  assert.equal(health?.version,require('./package.json').version)
  assert.equal(health.db,'ok')
  assert.deepEqual(await request('auth/setup'),{firstRun:true,registrationOpen:true})
  const user={email:'smoke@example.org', password:randomUUID()}
  await request('auth/register',{...user,name:'Demo',organization:'Smoke'})
  assert.equal((await request('auth/setup')).registrationOpen,false)
  assert.equal((await request('auth/login',user)).master.role,'owner')
}
check().catch(error=>{console.error(error);process.exitCode=1})
JS
dump=$(python3 scripts/backup.py backup --dir "$tmp")
python3 scripts/backup.py verify "$dump"
echo 'Compose smoke test passed'
