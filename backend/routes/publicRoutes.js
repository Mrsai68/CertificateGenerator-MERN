import express from 'express';
import IssuedCertificate from '../models/IssuedCertificate.js';
import StudentProfile from '../models/StudentProfile.js';
import { verifyCertificateSnapshot } from '../services/certificateHashService.js';
import { verifyCertificateSignature } from '../services/certificateSignatureService.js';

const router = express.Router();

// @route   GET /api/v1/public/verify/:token
// @desc    Public verification of certificate authenticity by token
router.get('/verify/:token', async (req, res, next) => {
  try {
    const { token } = req.params;

    const cert = await IssuedCertificate.findOne({ verificationToken: token }).populate({
      path: 'request',
      populate: { path: 'user' }
    });

    if (!cert || !cert.isValid) {
      return res.json({
        valid: false,
        message: 'Document Tampered or Invalid Certificate Token.'
      });
    }

    const certRequest = cert.request;
    const user = certRequest?.user;

    // New certificates are verified against their immutable issuance snapshot.
    // Older records without a stored digest remain verifiable as legacy records.
    const hasIntegrityHash = Boolean(cert.documentHash && cert.certificateData);
    const integrityVerified = hasIntegrityHash
      ? verifyCertificateSnapshot(cert.certificateData, cert.documentHash)
      : null;

    if (hasIntegrityHash && !integrityVerified) {
      return res.json({
        valid: false,
        integrityVerified: false,
        signatureVerified: false,
        message: 'Certificate integrity check failed. The stored certificate data does not match its SHA-256 hash.'
      });
    }

    const hasDigitalSignature = Boolean(cert.digitalSignature && cert.documentHash);
    const signatureVerified = hasDigitalSignature
      ? verifyCertificateSignature({
          documentHash: cert.documentHash,
          signature: cert.digitalSignature,
          signingKeyFingerprint: cert.signingKeyFingerprint
        })
      : null;

    if (hasDigitalSignature && !signatureVerified) {
      return res.json({
        valid: false,
        integrityVerified,
        signatureVerified: false,
        message: 'Certificate digital signature verification failed.'
      });
    }

    const profile = hasIntegrityHash
      ? cert.certificateData
      : (user ? await StudentProfile.findOne({ user: user._id }) : null);
    const displayName = profile?.fullName || user?.username || 'N/A';

    return res.json({
      valid: true,
      integrityVerified,
      integrityStatus: hasIntegrityHash ? 'SHA-256 verified' : 'legacy-unhashed',
      signatureVerified,
      signatureAlgorithm: cert.signatureAlgorithm || null,
      signingKeyFingerprint: cert.signingKeyFingerprint || null,
      digitalSignature: cert.digitalSignature || null,
      documentHash: cert.documentHash || null,
      message: 'Authentic Bonafide Certificate Verified!',
      certificateNumber: cert.certificateNumber,
      fullName: displayName,
      enrollmentNo: profile ? profile.enrollmentNo : 'N/A',
      department: profile ? profile.department : (user ? user.department : 'Engineering'),
      yearOfStudy: profile ? profile.yearOfStudy : 'Diploma Study',
      academicYear: profile ? profile.academicYear : '2025-2026',
      purpose: hasIntegrityHash ? profile.purpose : (certRequest ? certRequest.purpose : 'Official'),
      issueDate: cert.issueDate
    });
  } catch (err) {
    next(err);
  }
});

export default router;
