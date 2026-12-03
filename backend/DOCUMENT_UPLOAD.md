# Secure Supporting Document Upload

Student certificate requests can include optional supporting evidence through:

- `POST /api/v1/requests/:requestId/documents`
- `GET /api/v1/requests/:requestId/documents`
- `GET /api/v1/requests/:requestId/documents/:documentId/download`

All routes require a valid bearer token. Upload is restricted to the student who owns a pending request. The owner, an HOD from the request owner's department, or an administrator may list and download the stored evidence.

## Upload payload

The upload endpoint accepts JSON:

```json
{
  "fileName": "supporting-proof.pdf",
  "mimeType": "application/pdf",
  "data": "<base64 file bytes>"
}
```

Allowed formats are PDF, PNG and JPEG, with a maximum decoded size of 4 MB per file and up to five files per request. The backend checks the extension and declared MIME type against the file's magic bytes; it does not trust the browser's file type alone. It sanitizes the display name, computes a SHA-256 digest and stores the binary in MongoDB. Files are not written to a user-controlled path.

Downloads are forced as attachments, use `X-Content-Type-Options: nosniff`, and have private no-store caching. The stored bytes are re-hashed before download; a mismatch returns HTTP 409.

## Operational notes

The Express JSON body limit is set to 6 MB to accommodate base64 overhead for a 4 MB file. MongoDB stores the file bytes in a separate attachment document. For high-volume production use, consider moving binary storage to a private object store with malware scanning and retention controls.

The magic-byte check validates the file container signature; it is not a full malware scan or a guarantee that every file is harmless. Only download files from trusted sources and consider integrating antivirus scanning before production deployment.
