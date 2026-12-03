import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import CertificateRequest from '../models/CertificateRequest.js';
import DocumentAttachment from '../models/DocumentAttachment.js';
import { protect, isStudent } from '../middleware/authMiddleware.js';

const router = express.Router();
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 5;

const FILE_TYPES = {
  pdf: { mime: 'application/pdf', magic: (b) => b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-' },
  png: { mime: 'image/png', magic: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  jpg: { mime: 'image/jpeg', magic: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff }
};

const getExtension = (name = '') => {
  const match = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] === 'jpeg' ? 'jpg' : (match?.[1] || '');
};

const canAccessRequest = (user, request) => {
  const owner = request.user?._id?.toString() || request.user?.toString();
  if (owner === user?._id?.toString() || user?.role === 'ROLE_ADMIN') return true;
  return user?.role === 'ROLE_HOD' && user.department === request.user?.department;
};

const loadRequest = async (requestId) => {
  if (!mongoose.isValidObjectId(requestId)) return null;
  return CertificateRequest.findById(requestId).populate('user', 'username department');
};

// Upload supporting evidence as a base64 JSON payload. The file is stored in MongoDB,
// never written to a user-controlled filesystem path.
router.post('/:requestId/documents', protect, isStudent, async (req, res, next) => {
  try {
    const request = await loadRequest(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'Certificate request not found.' });
    if (request.user?._id?.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can upload documents only to your own request.' });
    }
    if (request.status !== 'PENDING') {
      return res.status(400).json({ message: 'Supporting documents can be uploaded only while the request is pending.' });
    }

    const { fileName, mimeType, data } = req.body || {};
    if (typeof fileName !== 'string' || fileName.length > 180 || typeof mimeType !== 'string' || typeof data !== 'string') {
      return res.status(400).json({ message: 'A valid file name, MIME type and base64 file payload are required.' });
    }

    const extension = getExtension(fileName);
    const type = FILE_TYPES[extension];
    if (!type || type.mime !== mimeType) {
      return res.status(415).json({ message: 'Only matching PDF, PNG and JPEG files are supported.' });
    }

    const base64 = data.replace(/^data:[^,]+,/, '');
    if (!base64 || base64.length > Math.ceil(MAX_FILE_BYTES * 4 / 3) + 8 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
      return res.status(413).json({ message: 'File is empty or exceeds the 4 MB upload limit.' });
    }

    const fileData = Buffer.from(base64, 'base64');
    const normalizedBase64 = fileData.toString('base64').replace(/=+$/, '');
    if (
      !fileData.length ||
      fileData.length > MAX_FILE_BYTES ||
      normalizedBase64 !== base64.replace(/=+$/, '')
    ) {
      return res.status(400).json({ message: 'Invalid base64 file payload.' });
    }
    if (!type.magic(fileData)) {
      return res.status(415).json({ message: 'The file content does not match its declared type.' });
    }

    const count = await DocumentAttachment.countDocuments({ request: request._id });
    if (count >= MAX_FILES_PER_REQUEST) {
      return res.status(400).json({ message: 'A maximum of 5 supporting documents is allowed per request.' });
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._ ()-]/g, '_').replace(/^\.+/, '').slice(0, 180) || `supporting-document.${extension}`;
    const attachment = await DocumentAttachment.create({
      request: request._id,
      uploadedBy: req.user._id,
      originalName: safeName,
      extension,
      contentType: type.mime,
      size: fileData.length,
      sha256: crypto.createHash('sha256').update(fileData).digest('hex'),
      fileData
    });

    return res.status(201).json({
      success: true,
      document: {
        id: attachment._id,
        fileName: attachment.originalName,
        contentType: attachment.contentType,
        size: attachment.size,
        sha256: attachment.sha256,
        uploadedAt: attachment.createdAt
      }
    });
  } catch (err) {
    next(err);
  }
});

// List attachment metadata for the request owner, its department HOD, or an admin.
router.get('/:requestId/documents', protect, async (req, res, next) => {
  try {
    const request = await loadRequest(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'Certificate request not found.' });
    if (!canAccessRequest(req.user, request)) return res.status(403).json({ message: 'Not authorized to view these documents.' });

    const documents = await DocumentAttachment.find({ request: request._id })
      .select('originalName extension contentType size sha256 createdAt uploadedBy')
      .sort({ createdAt: -1 });

    return res.json(documents);
  } catch (err) {
    next(err);
  }
});

// Download is always an attachment, never rendered inline; nosniff prevents MIME guessing.
router.get('/:requestId/documents/:documentId/download', protect, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) {
      return res.status(400).json({ message: 'Invalid document ID.' });
    }
    const request = await loadRequest(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'Certificate request not found.' });
    if (!canAccessRequest(req.user, request)) return res.status(403).json({ message: 'Not authorized to download this document.' });

    const document = await DocumentAttachment.findOne({
      _id: req.params.documentId,
      request: request._id
    }).select('+fileData');
    if (!document) return res.status(404).json({ message: 'Supporting document not found.' });

    const actualHash = crypto.createHash('sha256').update(document.fileData).digest('hex');
    if (actualHash !== document.sha256) {
      return res.status(409).json({ message: 'Stored supporting document failed its integrity check.' });
    }

    res.setHeader('Content-Type', document.contentType);
    res.setHeader('Content-Length', document.size);
    res.setHeader('Content-Disposition', `attachment; filename="supporting-document-${document._id}.${document.extension}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.send(document.fileData);
  } catch (err) {
    next(err);
  }
});

export default router;
