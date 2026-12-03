import crypto from 'crypto';

const readPem = (value) => {
  if (!value || typeof value !== 'string') return null;
  return value.replace(/\\n/g, '\n').trim();
};

export const getCertificatePublicKey = () => {
  const publicPem = readPem(process.env.CERTIFICATE_SIGNING_PUBLIC_KEY);
  if (!publicPem) {
    throw new Error('Certificate public key is not configured.');
  }

  const publicKey = crypto.createPublicKey(publicPem);
  const keyFingerprint = crypto
    .createHash('sha256')
    .update(publicKey.export({ type: 'spki', format: 'der' }))
    .digest('hex');

  return { publicKey, keyFingerprint };
};

export const getCertificateSigningKeys = () => {
  const privatePem = readPem(process.env.CERTIFICATE_SIGNING_PRIVATE_KEY);
  if (!privatePem) {
    throw new Error('Certificate private key is not configured.');
  }

  const { publicKey, keyFingerprint } = getCertificatePublicKey();
  const privateKey = crypto.createPrivateKey(privatePem);
  const derivedPublicKey = crypto.createPublicKey(privateKey);
  const derivedFingerprint = crypto
    .createHash('sha256')
    .update(derivedPublicKey.export({ type: 'spki', format: 'der' }))
    .digest('hex');

  if (derivedFingerprint !== keyFingerprint) {
    throw new Error('Certificate signing private/public keys do not match.');
  }

  return { privateKey, publicKey, keyFingerprint };
};

// Sign the SHA-256 digest, not the PDF bytes. The digest represents the
// immutable certificate snapshot and is stable across PDF regeneration.
export const signCertificateHash = (documentHash) => {
  if (typeof documentHash !== 'string' || !/^[a-f0-9]{64}$/i.test(documentHash)) {
    throw new Error('A valid SHA-256 document hash is required for signing.');
  }

  const { privateKey, keyFingerprint } = getCertificateSigningKeys();
  const signature = crypto
    .sign('RSA-SHA256', Buffer.from(documentHash, 'utf8'), privateKey)
    .toString('base64');

  return {
    signature,
    signatureAlgorithm: 'RSA-SHA256',
    signingKeyFingerprint: keyFingerprint
  };
};

export const verifyCertificateSignature = ({ documentHash, signature, signingKeyFingerprint }) => {
  if (
    typeof documentHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(documentHash) ||
    typeof signature !== 'string' ||
    !signature.trim()
  ) {
    return false;
  }

  try {
    const { publicKey, keyFingerprint } = getCertificatePublicKey();
    if (signingKeyFingerprint && signingKeyFingerprint !== keyFingerprint) return false;

    return crypto.verify(
      'RSA-SHA256',
      Buffer.from(documentHash, 'utf8'),
      publicKey,
      Buffer.from(signature, 'base64')
    );
  } catch {
    return false;
  }
};
