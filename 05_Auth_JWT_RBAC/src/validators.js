const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const isString = (v) => typeof v === 'string';

export function validateRegister(body) {
  const errors = [];
  const { email, name, password } = body ?? {};

  if (!isString(email) || !EMAIL.test(email.trim()) || email.length > 254) errors.push({ field: 'email', message: 'A valid email is required' });
  if (!isString(name) || name.trim().length < 2 || name.trim().length > 50) errors.push({ field: 'name', message: 'name must be 2-50 characters' });
  if (!isString(password) || password.length < 8) errors.push({ field: 'password', message: 'password must be at least 8 characters' });
  else if (password.length > 72) errors.push({ field: 'password', message: 'password must be at most 72 characters (bcrypt limit)' });
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) errors.push({ field: 'password', message: 'password must contain a letter and a number' });

  return { errors, value: { email, name, password } };
}

export function validateLogin(body) {
  const { email, password } = body ?? {};
  const errors = [];
  if (!isString(email) || !email.trim()) errors.push({ field: 'email', message: 'email is required' });
  if (!isString(password) || !password) errors.push({ field: 'password', message: 'password is required' });
  return { errors, value: { email, password } };
}
