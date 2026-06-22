exports.isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
exports.normalizePhone = (p) => p.replace(/[^0-9+]/g, '');
