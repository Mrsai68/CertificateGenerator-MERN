import mongoose from 'mongoose';

const issuedCertificateSchema = new mongoose.Schema({
  request: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CertificateRequest',
    required: true,
    unique: true
  },
  certificateNumber: {
    type: String,
    required: true,
    unique: true
  },
  verificationToken: {
    type: String,
    required: true,
    unique: true
  },
  issueDate: {
    type: Date,
    default: Date.now
  },
  isValid: {
    type: Boolean,
    default: true
  },
  // Immutable issuance-time data and its SHA-256 integrity digest.
  certificateData: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  documentHash: {
    type: String,
    default: null,
    match: /^[a-f0-9]{64}$/i
  },
  // RSA-SHA256 signature over documentHash; private key is never stored here.
  digitalSignature: {
    type: String,
    default: null
  },
  signatureAlgorithm: {
    type: String,
    default: null
  },
  signingKeyFingerprint: {
    type: String,
    default: null
  }
});

const IssuedCertificate = mongoose.model('IssuedCertificate', issuedCertificateSchema);
export default IssuedCertificate;
