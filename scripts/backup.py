"""Host-side PostgreSQL backups for the standard Bazaltix CRM Compose stack."""
import argparse
import hashlib
import os
from pathlib import Path
import secrets
import subprocess as sp
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
PG = ['-U', 'crm', '-d', 'crm']


def compose(project, *args, **kwargs):
    command = ['docker', 'compose']
    if project:
        command += ['-p', project, '-f', 'compose.yaml']
    return sp.run(command + list(args), cwd=ROOT, check=True, **kwargs)


def db(project, *args, **kwargs):
    return compose(project, 'exec', '-T', 'db', *args, **kwargs)


def digest(stream):
    result = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b''):
        result.update(block)
    stream.seek(0)
    return result.hexdigest()


def backup(folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    name = time.strftime('crm-%Y%m%d-%H%M%S-') + secrets.token_hex(4)
    path = folder / (name + '.dump')
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
        partial = Path(tmp.name)
    try:
        with partial.open('w+b') as out:
            db(None, 'pg_dump', *PG, '-Fc', '--no-owner', '--no-acl', stdout=out)
            out.seek(0)
            db(None, 'pg_restore', '-l', stdin=out, stdout=sp.DEVNULL)
            out.seek(0)
            with path.with_suffix('.sha256').open('x') as manifest:
                manifest.write(f'{digest(out)}  {path.name}\n')
        partial.rename(path)
    finally:
        partial.unlink(missing_ok=True)
    print(path.absolute())


def restore(path, keep):
    with path.open('rb') as stream:
        expected = path.with_suffix('.sha256').read_text().split()
        if not expected or expected[0] != digest(stream):
            raise ValueError('Контрольная сумма не совпала')
        project = 'crm-copy-' + secrets.token_hex(10)
        print('Проект', project, flush=True)
        ready = False
        try:
            compose(project, 'up', '-d', 'db')
            for _ in range(90):
                try:
                    db(project, 'pg_isready', '-h', '127.0.0.1', *PG,
                       stdout=sp.DEVNULL, stderr=sp.DEVNULL)
                    break
                except sp.CalledProcessError:
                    time.sleep(1)
            else:
                raise TimeoutError('PostgreSQL не запустился')
            db(project, 'pg_restore', *PG, '--single-transaction', '--no-owner',
               '--no-privileges', stdin=stream)
            db(project, 'psql', *PG, '-X', '-v', 'ON_ERROR_STOP=1', '-c', """
                SELECT (SELECT count(*) FROM organizations) AS organizations,
                       (SELECT count(*) FROM masters) AS members,
                       (SELECT count(*) FROM work_orders) AS orders;
                UPDATE masters SET "telegramBotToken"=NULL, "telegramChatId"=NULL,
                    "telegramBotUsername"=NULL, "botIsRunning"=false;
                DELETE FROM cms_links;
                DO $$ BEGIN
                    IF to_regclass('integration_keys') IS NOT NULL THEN
                        DELETE FROM integration_keys;
                        DELETE FROM webhook_targets;
                    END IF;
                END $$;
            """)
            ready = True
        finally:
            if not (keep and ready):
                compose(project, 'down', '-v')
        print('Проверка восстановления пройдена.')
        if keep:
            print('Все интеграции отключены в копии. Запуск из каталога CRM')
            print(f'CRM_PORT=18080 docker compose -p {project} -f compose.yaml up -d --build')
            print('Остановка с сохранением данных')
            print(f'docker compose -p {project} -f compose.yaml down')


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('backup').add_argument('--dir', type=Path, default=Path.home() / 'crm-backups')
    for action in ('verify', 'restore'):
        commands.add_parser(action).add_argument('dump', type=Path)
    args = parser.parse_args()
    if args.action == 'backup':
        backup(args.dir)
    else:
        restore(args.dump, args.action == 'restore')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, sp.CalledProcessError) as error:
        raise SystemExit(str(error))
