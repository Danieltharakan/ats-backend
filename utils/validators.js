const mongoose = require('mongoose');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME_RE = /^[A-Za-z][A-Za-z\s.'-]*$/;
const PHONE_FULL_RE = /^\+(\d{1,4})\s+(\d{10})$/;
const PHONE_DIGITS_RE = /^\d{10}$/;
const COUNTRY_CODE_RE = /^\+\d{1,4}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const todayISO = () => {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
};

const isValidObjectId = (v) => mongoose.Types.ObjectId.isValid(String(v || ''));

const cleanStr = (v) => (typeof v === 'string' ? v.trim() : '');

const validateEmail = (v) => {
  const s = cleanStr(v).toLowerCase();
  if (!s) return 'Email is required';
  if (!EMAIL_RE.test(s)) return 'Enter a valid email address';
  if (s.length > 120) return 'Email must be 120 characters or fewer';
  return null;
};

const validatePassword = (v, { required = true, label = 'Password' } = {}) => {
  if (!v) return required ? `${label} is required` : null;
  if (typeof v !== 'string') return `${label} must be text`;
  if (v.length < 6) return `${label} must be at least 6 characters`;
  if (v.length > 64) return `${label} must be 64 characters or fewer`;
  return null;
};

const validatePersonName = (v) => {
  const s = cleanStr(v);
  if (!s) return 'Full name is required';
  if (s.length < 2) return 'Full name must be at least 2 characters';
  if (s.length > 80) return 'Full name must be 80 characters or fewer';
  if (!NAME_RE.test(s)) return 'Full name can only contain letters, spaces, dots, hyphens, and apostrophes';
  return null;
};

// Accepts either phone="+91 9876543210" OR (countryCode="+91", phone="9876543210")
const parseAndValidatePhone = (phone, countryCode, { required = true } = {}) => {
  const raw = cleanStr(phone);
  const cc = cleanStr(countryCode);
  if (!raw) {
    return required
      ? { error: 'Mobile number is required', value: '' }
      : { error: null, value: '' };
  }
  if (cc) {
    if (!COUNTRY_CODE_RE.test(cc)) return { error: 'Select a valid country code', value: '' };
    const digits = raw.replace(/\s+/g, '');
    if (!PHONE_DIGITS_RE.test(digits)) return { error: 'Mobile number must be exactly 10 digits', value: '' };
    return { error: null, value: `${cc} ${digits}` };
  }
  const m = raw.match(PHONE_FULL_RE);
  if (m) return { error: null, value: `+${m[1]} ${m[2]}` };
  const digitsOnly = raw.replace(/\D/g, '');
  if (!raw.startsWith('+')) {
    return { error: 'Include country code and a 10-digit mobile number (e.g. +91 9876543210)', value: '' };
  }
  if (digitsOnly.length < 11) return { error: 'Mobile number must be exactly 10 digits after the country code', value: '' };
  return { error: 'Enter a valid phone number with country code and 10 digits', value: '' };
};

const validateDomainName = (v) => {
  const s = cleanStr(v);
  if (!s) return 'Domain name is required';
  if (s.length < 2) return 'Domain name must be at least 2 characters';
  if (s.length > 60) return 'Domain name must be 60 characters or fewer';
  if (!/[A-Za-z]/.test(s)) return 'Domain name must contain letters';
  return null;
};

const validateDescription = (v, { max = 300, label = 'Description', required = false, min = 0 } = {}) => {
  const s = cleanStr(v);
  if (!s) return required ? `${label} is required` : null;
  if (min && s.length < min) return `${label} must be at least ${min} characters`;
  if (s.length > max) return `${label} must be ${max} characters or fewer`;
  return null;
};

const validateDate = (v, { required = false, notPast = false, label = 'Date' } = {}) => {
  const s = cleanStr(v);
  if (!s) return required ? `${label} is required` : null;
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s))) return `Enter a valid ${label.toLowerCase()}`;
  if (notPast && s < todayISO()) return `${label} cannot be in the past`;
  return null;
};

const sendErrors = (res, errors) => {
  const filtered = Object.fromEntries(Object.entries(errors).filter(([, msg]) => !!msg));
  if (Object.keys(filtered).length) {
    return res.status(400).json({ message: Object.values(filtered)[0], errors: filtered });
  }
  return null;
};

module.exports = {
  EMAIL_RE,
  NAME_RE,
  PHONE_DIGITS_RE,
  COUNTRY_CODE_RE,
  TIME_RE,
  DATE_RE,
  todayISO,
  isValidObjectId,
  cleanStr,
  validateEmail,
  validatePassword,
  validatePersonName,
  parseAndValidatePhone,
  validateDomainName,
  validateDescription,
  validateDate,
  sendErrors,
};
