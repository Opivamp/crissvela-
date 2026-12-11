export const REQUEST_STATUSES = ['New', 'In review', 'Scheduled', 'Completed', 'Closed'];
export const URGENCY_LEVELS = ['Standard', 'Urgent', 'Emergency'];
export const SERVICE_CATEGORIES = ['Repairs', 'Installations', 'Maintenance'];
export const SERVICE_ICONS = [
  'leak',
  'drain',
  'heater',
  'fixture',
  'pipe',
  'commercial',
  'wrench',
  'shield',
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function cleanString(val, maxLen = 500) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\0/g, '').trim().slice(0, maxLen);
}

export function isValidIsoDate(val) {
  if (!ISO_DATE_REGEX.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateServiceRequestInput(body, validServiceNames = []) {
  const errors = {};

  const name = cleanString(body.name, 120);
  const email = cleanString(body.email, 160);
  const phone = cleanString(body.phone, 40);
  const cityOrPostal = cleanString(body.cityOrPostal, 120);
  const serviceName = cleanString(body.serviceName || body.service, 120);
  const urgency = cleanString(body.urgency || 'Standard', 40);
  const preferredDate = cleanString(body.preferredDate, 20);
  const description = cleanString(body.description, 2000);

  if (name.length < 2) {
    errors.name = 'Please enter your full name (at least 2 characters).';
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (phone) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      errors.phone = 'Phone number must contain 7 to 15 digits, or leave it blank.';
    }
  }

  if (cityOrPostal.length < 2) {
    errors.cityOrPostal = 'Please enter your city or postal code.';
  }

  if (!serviceName) {
    errors.serviceName = 'Please select a plumbing service.';
  } else if (validServiceNames.length > 0 && !validServiceNames.includes(serviceName)) {
    errors.serviceName = 'Please select one of the available services.';
  }

  if (!URGENCY_LEVELS.includes(urgency)) {
    errors.urgency = 'Please select a valid urgency level.';
  }

  if (preferredDate && !isValidIsoDate(preferredDate)) {
    errors.preferredDate = 'Please provide a valid date (YYYY-MM-DD).';
  }

  if (description.length < 10) {
    errors.description = 'Please describe the plumbing issue (at least 10 characters).';
  } else {
    const linkMatches = description.match(/https?:\/\//gi) || [];
    if (linkMatches.length > 2) {
      errors.description = 'Please remove excessive links from your description.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      name,
      email,
      phone,
      cityOrPostal,
      serviceName,
      urgency,
      preferredDate,
      description,
    },
  };
}

export function validateAdminRequestUpdate(body) {
  const errors = {};
  const status = cleanString(body.status, 40);
  const confirmedDate = cleanString(body.confirmedDate, 20);
  const internalNotes = cleanString(body.internalNotes, 3000);

  if (!REQUEST_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${REQUEST_STATUSES.join(', ')}.`;
  }

  if (confirmedDate && !isValidIsoDate(confirmedDate)) {
    errors.confirmedDate = 'Confirmed appointment date must be a valid YYYY-MM-DD date.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      status,
      confirmedDate,
      internalNotes,
    },
  };
}

export function validateSettingsInput(body) {
  const errors = {};
  const phone = cleanString(body.phone, 40);
  const whatsapp = cleanString(body.whatsapp, 40);
  const email = cleanString(body.email, 160);
  const hours = cleanString(body.hours, 200);
  const serviceAreaLabel = cleanString(body.serviceAreaLabel, 240);
  const streetAddress = cleanString(body.streetAddress, 200);
  const locality = cleanString(body.locality, 100);
  const region = cleanString(body.region, 80);
  const postalCode = cleanString(body.postalCode, 30);

  if (phone) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      errors.phone = 'Phone number should contain 7 to 15 digits.';
    }
  }

  if (whatsapp) {
    const digits = whatsapp.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      errors.whatsapp = 'WhatsApp number must include country code (8 to 15 digits).';
    }
  }

  if (email && !EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid business email address.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      phone,
      whatsapp,
      email,
      hours,
      serviceAreaLabel,
      streetAddress,
      locality,
      region,
      postalCode,
    },
  };
}

export function validateServiceInput(body) {
  const errors = {};
  const name = cleanString(body.name, 100);
  const description = cleanString(body.description, 400);
  const category = cleanString(body.category, 40);
  const icon = cleanString(body.icon, 40);
  const active = body.active === undefined ? true : Boolean(body.active);
  const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;

  if (name.length < 2) {
    errors.name = 'Service name must be at least 2 characters.';
  }
  if (description.length < 10) {
    errors.description = 'Service description must be at least 10 characters.';
  }
  if (!SERVICE_CATEGORIES.includes(category)) {
    errors.category = `Category must be one of: ${SERVICE_CATEGORIES.join(', ')}.`;
  }
  if (!SERVICE_ICONS.includes(icon)) {
    errors.icon = `Icon must be one of: ${SERVICE_ICONS.join(', ')}.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      name,
      description,
      category,
      icon,
      active,
      sortOrder,
    },
  };
}

export function validateServiceAreaInput(body) {
  const errors = {};
  const city = cleanString(body.city, 100);
  const region = cleanString(body.region, 80);
  const postalCodesRaw = cleanString(body.postalCodes, 500);
  const notes = cleanString(body.notes, 200);
  const active = body.active === undefined ? true : Boolean(body.active);

  const postalList = postalCodesRaw
    .split(/[,\s;]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (city.length < 2 && postalList.length === 0) {
    errors.city = 'Enter a city name and/or at least one postal code.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      city,
      region,
      postalCodes: postalList.join(', '),
      notes,
      active,
    },
  };
}
