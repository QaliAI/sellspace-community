const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');

const prefix = 'ssvault:v1:';

function vaultKey() {
  const key = Buffer.from(process.env.SELLSPACE_VAULT_KEY || '', 'base64');
  if (key.length !== 32) throw new Error('Configure SELLSPACE_VAULT_KEY with 32 random bytes encoded as base64.');
  return key;
}

function openSecret(workspace, field, value) {
  // Read existing installations until the owner re-saves the vault.
  if (!value || !value.startsWith(prefix)) return value;
  const bytes = Buffer.from(value.slice(prefix.length), 'base64');
  const cipher = createDecipheriv('aes-256-gcm', vaultKey(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(workspace + ':' + field));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8');
}

function sealVault(row) {
  const key = vaultKey();
  const result = { workspace_id: row.workspace_id };
  for (const [field, value] of Object.entries(row)) {
    if (field === 'workspace_id' || !value) continue;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(row.workspace_id + ':' + field));
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    result[field] = prefix + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
  }
  return result;
}

module.exports = { openSecret, sealVault };
