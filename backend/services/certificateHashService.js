import crypto from 'crypto';

const normalizeDate = (value) => {
  const date = value ? new Date(value) : new Date(0);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
};

// Snapshot the exact certificate details at issuance time so later profile edits
// do not silently change what an already-issued certificate represents.
export const buildCertificateSnapshot = ({ issuedCert, profile, request }) => ({
  certificateNumber: String(issuedCert.certificateNumber),
  verificationToken: String(issuedCert.verificationToken),
  issueDate: normalizeDate(issuedCert.issueDate),
  approvedDate: normalizeDate(request.approvedDate),
  fullName: String(profile.fullName || request.user?.username || 'STUDENT'),
  enrollmentNo: String(profile.enrollmentNo || 'N/A'),
  department: String(profile.department || request.user?.department || 'Engineering'),
  yearOfStudy: String(profile.yearOfStudy || 'Diploma Study'),
  academicYear: String(profile.academicYear || '2025-2026'),
  purpose: String(request.purpose || 'Official'),
  ...(request.approvedBy ? { approvedByName: String(request.approvedBy.username || 'Authorized HOD'), approvedByRole: String(request.approvedBy.role || 'ROLE_HOD'), approvedByDepartment: String(request.approvedBy.department || profile.department || 'Engineering') } : {})
});

const canonicalPayload = (data) => JSON.stringify({
  certificateNumber: String(data.certificateNumber),
  verificationToken: String(data.verificationToken),
  issueDate: normalizeDate(data.issueDate),
  approvedDate: normalizeDate(data.approvedDate),
  fullName: String(data.fullName),
  enrollmentNo: String(data.enrollmentNo),
  department: String(data.department),
  yearOfStudy: String(data.yearOfStudy),
  academicYear: String(data.academicYear),
  purpose: String(data.purpose),
  ...(Object.prototype.hasOwnProperty.call(data, 'approvedByName') ? { approvedByName: String(data.approvedByName), approvedByRole: String(data.approvedByRole || 'ROLE_HOD'), approvedByDepartment: String(data.approvedByDepartment || data.department || 'Engineering') } : {})
});

export const hashCertificateSnapshot = (snapshot) =>
  crypto.createHash('sha256').update(canonicalPayload(snapshot), 'utf8').digest('hex');

export const verifyCertificateSnapshot = (snapshot, expectedHash) => {
  if (!snapshot || typeof expectedHash !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedHash)) {
    return false;
  }

  const actual = Buffer.from(hashCertificateSnapshot(snapshot), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};
