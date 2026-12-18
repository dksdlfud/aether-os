/**
 * Client-side AES-256-GCM + PBKDF2-SHA256 File Encryption Vault
 * Zero-backend cryptographic protection using browser Web Crypto API.
 */

const VAULT_PREFIX = 'AETHER_ENC_V1:';
const PBKDF2_ITERATIONS = 100_000;

export interface VaultPlainPayload {
  origName: string;
  origMime: string;
  content: string;
}

interface VaultEnvelope {
  v: 1;
  salt: string;
  iv: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function deriveAesGcmKey(
  passphrase: string,
  salt: Uint8Array,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export function isVaultContent(content?: string): boolean {
  return Boolean(content && content.startsWith(VAULT_PREFIX));
}

export async function encryptVaultPayload(
  payload: VaultPlainPayload,
  passphrase: string
): Promise<string> {
  if (!passphrase || passphrase.length < 2) {
    throw new Error('암호는 최소 2자 이상 입력해 주세요.');
  }

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(passphrase, salt, ['encrypt']);

  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );

  const envelope: VaultEnvelope = {
    v: 1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };

  return VAULT_PREFIX + JSON.stringify(envelope);
}

export async function decryptVaultPayload(
  rawContent: string,
  passphrase: string
): Promise<VaultPlainPayload> {
  if (!rawContent.startsWith(VAULT_PREFIX)) {
    throw new Error('유효한 AetherOS 암호화 파일이 아닙니다.');
  }

  let envelope: VaultEnvelope;
  try {
    envelope = JSON.parse(rawContent.slice(VAULT_PREFIX.length)) as VaultEnvelope;
  } catch {
    throw new Error('암호화 파일 헤더가 손상되었습니다.');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const key = await deriveAesGcmKey(passphrase, salt, ['decrypt']);

  try {
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    const decoded = new TextDecoder().decode(plainBuf);
    return JSON.parse(decoded) as VaultPlainPayload;
  } catch {
    throw new Error('비밀번호가 일치하지 않거나 파일이 변조되었습니다.');
  }
}
