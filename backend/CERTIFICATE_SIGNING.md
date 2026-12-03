# Certificate RSA Digital Signature Setup

New certificate issuance requires an institution-managed RSA key pair.

## 1. Generate a key pair

Run these commands in a secure terminal on a trusted machine:

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out certificate-private.pem
openssl pkey -in certificate-private.pem -pubout -out certificate-public.pem
```

Keep `certificate-private.pem` secret and outside source control. Never paste it into GitHub, frontend code, chat, or a public issue. Back it up securely. The public key may be deployed with the backend.

## 2. Configure backend environment variables

Set these server-side environment variables in the backend deployment (and in the local backend `.env` for development):

- `CERTIFICATE_SIGNING_PRIVATE_KEY`: complete contents of `certificate-private.pem`
- `CERTIFICATE_SIGNING_PUBLIC_KEY`: complete contents of `certificate-public.pem`

If the hosting dashboard requires a single-line value, replace each newline with the two characters `\n`. The backend converts those escaped newlines before loading the PEM keys.

The backend checks that the public key matches the private key. Certificate approval returns HTTP 503 until both keys are configured correctly; it will not issue an unsigned new certificate.

## 3. What is signed and verified

The server signs the stored SHA-256 certificate snapshot digest using RSA-SHA256. The private key is used only by the backend at issuance. Public verification uses the public key and checks both the snapshot hash and digital signature. The public verification response includes the algorithm, key fingerprint, signature, and verification result.

The PDF displays the signature algorithm and a shortened public-key fingerprint. The signature is over the immutable certificate data digest, not the generated PDF bytes, so PDF regeneration does not invalidate the signature.

## 4. Key rotation

Keep the public key corresponding to every previously issued signing key available for verification. This initial implementation is configured for one active key pair; changing the configured key pair will cause certificates signed by the previous key to fail verification until historical-key lookup is added.

## Important

This is an application-level RSA cryptographic signature. It is **not**, by itself, a government-issued eSign certificate, licensed Certificate Authority signature, or legal PKI accreditation. Do not describe it as one.
