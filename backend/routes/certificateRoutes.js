import express from 'express';
import mongoose from 'mongoose';
import CertificateRequest from '../models/CertificateRequest.js';
import IssuedCertificate from '../models/IssuedCertificate.js';
import StudentProfile from '../models/StudentProfile.js';
import { protect } from '../middleware/authMiddleware.js';
import { generateCertificatePdf } from '../services/pdfService.js';

const router = express.Router();

// @route   GET /api/v1/certificates/download/:requestId
// @desc    Download an approved certificate PDF (owner, same-department HOD, or admin)
router.get('/download/:requestId', protect, async (req, res, next) => {
  try {
    const { requestId } = req.params;

    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Invalid certificate request ID', success: false });
    }

    const certRequest = await CertificateRequest.findById(requestId).populate('user');
    if (!certRequest) {
      return res.status(404).json({ message: 'Certificate request not found', success: false });
    }

    const requestOwnerId = certRequest.user?._id?.toString();
    const currentUserId = req.user?._id?.toString();
    const isOwner = requestOwnerId && currentUserId === requestOwnerId;
    const isAdmin = req.user?.role === 'ROLE_ADMIN';
    const isHodForDepartment =
      req.user?.role === 'ROLE_HOD' &&
      req.user.department === certRequest.user?.department;

    if (!isOwner && !isAdmin && !isHodForDepartment) {
      return res.status(403).json({
        message: 'You are not authorized to download this certificate.',
        success: false
      });
    }

    if (certRequest.status !== 'APPROVED') {
      return res.status(400).json({ message: 'Certificate has not been approved yet.', success: false });
    }

    const issuedCert = await IssuedCertificate.findOne({ request: certRequest._id, isValid: true });
    if (!issuedCert) {
      return res.status(404).json({ message: 'Valid issued certificate record not found', success: false });
    }

    let profile = await StudentProfile.findOne({ user: certRequest.user._id });
    if (!profile) {
      profile = {
        fullName: certRequest.user.username,
        enrollmentNo: 'N/A',
        department: certRequest.user.department || 'Engineering',
        yearOfStudy: 'Diploma Study',
        academicYear: '2025-2026'
      };
    }

    const pdfBuffer = await generateCertificatePdf(issuedCert, profile, certRequest);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Bonafide_Certificate_${requestId}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

export default router;
