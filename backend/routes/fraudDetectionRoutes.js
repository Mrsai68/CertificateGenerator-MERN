import express from 'express';
import mongoose from 'mongoose';
import IssuedCertificate from '../models/IssuedCertificate.js';
import DocumentAttachment from '../models/DocumentAttachment.js';
import StudentProfile from '../models/StudentProfile.js';
import User from '../models/User.js';
import { protect, isAdminOrHod } from '../middleware/authMiddleware.js';

const router = express.Router();
const FEATURE_KEYS = [
  'name_length', 'enrollment_length', 'purpose_length', 'issue_age_days',
  'attachment_count', 'pdf_count', 'image_count', 'total_attachment_bytes',
  'has_hash', 'has_signature', 'enrollment_duplicate_count'
];

router.post('/analyze/:certificateId', protect, isAdminOrHod, async (req, res, next) => {
  try {
    const { certificateId } = req.params;
    if (!mongoose.isValidObjectId(certificateId)) {
      return res.status(400).json({ success: false, message: 'Invalid certificate ID.' });
    }

    const certificate = await IssuedCertificate.findById(certificateId).populate({
      path: 'request',
      populate: { path: 'user' }
    });
    if (!certificate || !certificate.request || !certificate.request.user) {
      return res.status(404).json({ success: false, message: 'Issued certificate not found.' });
    }

    const request = certificate.request;
    const user = request.user;
    if (req.user.role === 'ROLE_HOD' && req.user.department !== user.department) {
      return res.status(403).json({ success: false, message: 'You can analyze certificates only in your department.' });
    }

    const profile = certificate.certificateData || await StudentProfile.findOne({ user: user._id }) || {};
    const attachments = await DocumentAttachment.find({ request: request._id }).select('extension size');
    const enrollmentNo = String(profile.enrollmentNo || '');
    const duplicateCount = enrollmentNo
      ? await StudentProfile.countDocuments({ enrollmentNo, user: { $ne: user._id } })
      : 0;
    const issueAgeDays = Math.max(0, Math.floor((Date.now() - new Date(certificate.issueDate).getTime()) / 86400000));
    const features = {
      name_length: String(profile.fullName || user.username || '').length,
      enrollment_length: enrollmentNo.length,
      purpose_length: String(profile.purpose || request.purpose || '').length,
      issue_age_days: issueAgeDays,
      attachment_count: attachments.length,
      pdf_count: attachments.filter(file => file.extension === 'pdf').length,
      image_count: attachments.filter(file => ['png', 'jpg'].includes(file.extension)).length,
      total_attachment_bytes: attachments.reduce((sum, file) => sum + Number(file.size || 0), 0),
      has_hash: Boolean(certificate.documentHash) ? 1 : 0,
      has_signature: Boolean(certificate.digitalSignature) ? 1 : 0,
      enrollment_duplicate_count: duplicateCount
    };

    const serviceUrl = process.env.FRAUD_AI_URL;
    if (!serviceUrl) {
      return res.status(503).json({ success: false, message: 'Fraud analysis service is not configured.', code: 'FRAUD_SERVICE_NOT_CONFIGURED' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let aiResponse;
    try {
      aiResponse = await fetch(`${serviceUrl.replace(/\/$/, '')}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.FRAUD_AI_API_KEY ? { 'X-API-Key': process.env.FRAUD_AI_API_KEY } : {})
        },
        body: JSON.stringify({ features }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    const result = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) {
      return res.status(aiResponse.status === 503 ? 503 : 502).json({
        success: false,
        message: result.detail || 'Fraud analysis service could not complete the request.'
      });
    }

    return res.json({
      success: true,
      certificateId: certificate._id,
      certificateNumber: certificate.certificateNumber,
      features,
      analysis: result,
      advisoryOnly: true,
      notice: 'This model score is a review aid, not proof of fraud. Verify the certificate hash, digital signature, source records and supporting documents before taking action.'
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      return res.status(504).json({ success: false, message: 'Fraud analysis service timed out.' });
    }
    next(err);
  }
});

export default router;
