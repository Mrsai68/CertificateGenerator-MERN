import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import CertificateRequest from '../models/CertificateRequest.js';
import DocumentAttachment from '../models/DocumentAttachment.js';
import { protect, isAdminOrHod } from '../middleware/authMiddleware.js';

const router = express.Router();
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg']);

router.post('/analyze/:requestId/:documentId', protect, isAdminOrHod, async (req, res, next) => {
  try {
    const { requestId, documentId } = req.params;
    if (!mongoose.isValidObjectId(requestId) || !mongoose.isValidObjectId(documentId)) {
      return res.status(400).json({ success: false, message: 'Invalid request or document ID.' });
    }

    const request = await CertificateRequest.findById(requestId).populate('user', 'username department');
    if (!request) return res.status(404).json({ success: false, message: 'Certificate request not found.' });

    const isAdmin = req.user.role === 'ROLE_ADMIN';
    const isHodForDepartment = req.user.role === 'ROLE_HOD' && req.user.department === request.user?.department;
    if (!isAdmin && !isHodForDepartment) {
      return res.status(403).json({ success: false, message: 'You can analyze evidence only within your authorized department.' });
    }

    const document = await DocumentAttachment.findOne({ _id: documentId, request: request._id }).select('+fileData');
    if (!document) return res.status(404).json({ success: false, message: 'Supporting document not found.' });
    if (!IMAGE_TYPES.has(document.contentType) || !['png', 'jpg'].includes(document.extension)) {
      return res.status(415).json({ success: false, message: 'Image tampering analysis currently supports PNG and JPEG attachments only.' });
    }
    if (!document.fileData?.length || document.fileData.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({ success: false, message: 'Image is empty or exceeds the analysis size limit.' });
    }

    const storedHash = crypto.createHash('sha256').update(document.fileData).digest('hex');
    if (storedHash !== document.sha256) {
      return res.status(409).json({ success: false, message: 'Stored image failed its SHA-256 integrity check.' });
    }

    const serviceUrl = process.env.IMAGE_TAMPER_AI_URL;
    if (!serviceUrl) {
      return res.status(503).json({ success: false, message: 'Image tampering analysis service is not configured.' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let aiResponse;
    try {
      aiResponse = await fetch(`${serviceUrl.replace(/\/$/, '')}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.IMAGE_TAMPER_API_KEY ? { 'X-API-Key': process.env.IMAGE_TAMPER_API_KEY } : {})
        },
        body: JSON.stringify({
          image_base64: document.fileData.toString('base64'),
          content_type: document.contentType
        }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    const analysis = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) {
      return res.status(aiResponse.status === 503 ? 503 : 502).json({
        success: false,
        message: analysis.detail || 'Image analysis service could not complete the request.'
      });
    }

    return res.json({
      success: true,
      requestId: request._id,
      documentId: document._id,
      fileName: document.originalName,
      originalSha256: document.sha256,
      analysis,
      advisoryOnly: true,
      notice: 'Image forensics can produce false positives from resizing, compression, screenshots, filters or ordinary editing. This result is not proof of fraud; compare with the original source and institutional records.'
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      return res.status(504).json({ success: false, message: 'Image analysis service timed out.' });
    }
    next(err);
  }
});

export default router;
