/*
 * WP-CLI on the Local site (its MySQL listens on a socket): `wp(php)` runs PHP code with WordPress loaded and returns
 * what it prints. Only for Local (safrozen.local); the scripts that need it say so.
 */
import { execSync } from 'node:child_process';
import { homedir } from 'node:os';

const SITE = `${homedir()}/Local Sites/safrozen/app/public`;
let sock = '';

export const wp = (php) => {
  sock ||= execSync('ls -d ~/Library/Application\\ Support/Local/run/*/mysql/mysqld.sock | head -1', { shell: '/bin/zsh' }).toString().trim();
  return execSync(`php -d memory_limit=1024M -d mysqli.default_socket="${sock}" "$(command -v wp)" eval-file -`, {
    cwd: SITE,
    input: `<?php ${php}`,
    shell: '/bin/zsh',
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .split('\n')
    .filter((l) => l && !l.startsWith('Deprecated'))
    .join('\n');
};

/** "Vitrine seulement" on a product: read, or set (true / false). */
export const showcase = (id, on) =>
  on === undefined
    ? wp(`echo get_post_meta(${id}, 'showcase_only', true) ? 1 : 0;`) === '1'
    : wp(on ? `update_post_meta(${id}, 'showcase_only', 1);` : `delete_post_meta(${id}, 'showcase_only');`);
