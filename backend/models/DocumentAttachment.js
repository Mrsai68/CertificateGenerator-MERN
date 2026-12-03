import mongoose from 'mongoose';

const documentAttachmentSchema = new mongoose.Schema({
  request: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CertificateRequest',
    required: true,
    index: true
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  originalName: {
    type: String,
    required: true,
    maxlength: 180
  },
  extension: {
    type: String,
    enum: ['pdf', 'png', 'jpg'],
    required: true
  },
  contentType: {
    type: String,
    enum: ['application/pdf', 'image/png', 'image/jpeg'],
    required: true
  },
  size: {
    type: Number,
    required: true,
    min: 1,
    max: 4 * 1024 * 1024
  },
  sha256: {
    type: String,
    required: true,
    match: /^[a-f0-9]{64}$/
  },
  fileData: {
    type: Buffer,
    required: true,
    select: false
  }
}, { timestamps: true });

documentAttachmentSchema.index({ request: 1, createdAt: -1 });

const DocumentAttachment = mongoose.model('DocumentAttachment', documentAttachmentSchema);
export default DocumentAttachment;
